-- KURINJI CREATIONS — order, payment, inventory and utility functions.
--
-- Restores confirm_paid_order_and_decrement_stock. Migration
-- 202611230003 replaced it with a version that silently dropped the inventory
-- sale ledger, loyalty earning, referral rewards and consumption of reserved
-- loyalty points. This version combines all behaviour atomically and adds
-- variant stock, sales counts and the corrected referral condition (the
-- previous code only rewarded referrals when the account already existed,
-- which the referral validation makes impossible).

create or replace function public.confirm_paid_order_and_decrement_stock(
  p_order_id uuid,
  p_payment_id text,
  p_signature text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.store_orders%rowtype;
  item jsonb;
  pid uuid;
  vid uuid;
  qty integer;
  prev_stock integer;
  new_stock integer;
  product_name text;
  account_row public.store_loyalty_accounts%rowtype;
  referrer_row public.store_loyalty_accounts%rowtype;
  earned integer;
  normalized_phone text;
  account_existed boolean;
begin
  select * into o from public.store_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  -- Idempotent across the browser callback and webhook retries.
  if o.payment_status in ('paid', 'refunded', 'partially_refunded') then
    return true;
  end if;

  -- A capture for an order that was already cancelled must be refunded, not fulfilled.
  if o.status = 'cancelled' then
    update public.store_orders
       set payment_status = 'paid',
           razorpay_payment_id = coalesce(razorpay_payment_id, p_payment_id),
           admin_note = concat_ws(E'\n', admin_note, 'Payment captured after cancellation - refund required.')
     where id = p_order_id;
    return true;
  end if;

  if not exists (select 1 from public.store_stock_adjustments where order_id = p_order_id) then
    -- Coupon usage, stock deduction and paid status commit or roll back together.
    if not public.claim_promo_usage_for_order(p_order_id) then
      raise exception 'Promotion is no longer available for this payment';
    end if;

    for item in select value from jsonb_array_elements(o.items) loop
      pid := (item ->> 'product_id')::uuid;
      vid := nullif(item ->> 'variant_id', '')::uuid;
      qty := (item ->> 'quantity')::integer;
      if qty is null or qty < 1 then raise exception 'Invalid order quantity'; end if;

      if vid is not null then
        update public.product_variants set stock_quantity = stock_quantity - qty
         where id = vid and product_id = pid and stock_quantity >= qty
         returning stock_quantity into new_stock;
      else
        update public.products set stock_quantity = stock_quantity - qty
         where id = pid and stock_quantity >= qty
         returning stock_quantity into new_stock;
      end if;
      if not found then raise exception 'Insufficient stock for product %', pid; end if;
      prev_stock := new_stock + qty;

      update public.products set sales_count = sales_count + qty where id = pid
        returning name into product_name;

      insert into public.store_inventory_logs
        (product_id, variant_id, product_name, adjustment, previous_stock, new_stock, reason, changed_by, event_type, order_id)
      values
        (pid, vid, coalesce(product_name, item ->> 'name', 'Product'), -qty, prev_stock, new_stock,
         'Paid order #' || o.order_number, null, 'sale', p_order_id);
    end loop;

    insert into public.store_stock_adjustments (order_id, payment_id) values (p_order_id, p_payment_id);
  end if;

  update public.store_orders
     set payment_status = 'paid',
         status = case when status = 'new' then 'confirmed' else status end,
         razorpay_payment_id = coalesce(razorpay_payment_id, p_payment_id),
         razorpay_signature = coalesce(razorpay_signature, p_signature),
         loyalty_redemption_status = case when coalesce(loyalty_points_redeemed, 0) > 0 then 'consumed' else loyalty_redemption_status end
   where id = p_order_id;

  update public.store_loyalty_redemptions set status = 'consumed', updated_at = now()
   where order_id = p_order_id and status = 'reserved';

  -- Loyalty: 1 point per Rs 100 paid on merchandise (shipping excluded).
  if not exists (select 1 from public.store_loyalty_ledger where order_id = p_order_id and event_type = 'order_reward') then
    normalized_phone := regexp_replace(coalesce(o.phone, ''), '[^0-9]', '', 'g');
    earned := greatest(0, floor((o.subtotal_paise - coalesce(o.discount_paise, 0) - coalesce(o.loyalty_discount_paise, 0))::numeric / 10000)::integer);
    if length(normalized_phone) >= 8 then
      select exists (select 1 from public.store_loyalty_accounts where phone = normalized_phone) into account_existed;
      insert into public.store_loyalty_accounts (phone, customer_name, email)
      values (normalized_phone, o.customer_name, o.email)
      on conflict (phone) do update
        set customer_name = excluded.customer_name,
            email = coalesce(excluded.email, public.store_loyalty_accounts.email),
            updated_at = now()
      returning * into account_row;

      if earned > 0 then
        update public.store_loyalty_accounts
           set points_balance = points_balance + earned,
               lifetime_points = lifetime_points + earned,
               tier = case when lifetime_points + earned >= 3000 then 'platinum'
                           when lifetime_points + earned >= 1500 then 'gold'
                           when lifetime_points + earned >= 500 then 'silver' else 'bronze' end,
               updated_at = now()
         where id = account_row.id;
        insert into public.store_loyalty_ledger (account_id, order_id, points, event_type, description)
        values (account_row.id, p_order_id, earned, 'order_reward', 'Reward for paid order #' || o.order_number);
      end if;

      if not account_existed and o.referrer_account_id is not null and o.referrer_account_id <> account_row.id
         and not exists (select 1 from public.store_referrals where referred_account_id = account_row.id) then
        select * into referrer_row from public.store_loyalty_accounts where id = o.referrer_account_id for update;
        if found then
          update public.store_loyalty_accounts
             set points_balance = points_balance + 50, lifetime_points = lifetime_points + 50,
                 tier = case when lifetime_points + 50 >= 3000 then 'platinum' when lifetime_points + 50 >= 1500 then 'gold'
                             when lifetime_points + 50 >= 500 then 'silver' else 'bronze' end,
                 updated_at = now()
           where id = account_row.id;
          update public.store_loyalty_accounts
             set points_balance = points_balance + 100, lifetime_points = lifetime_points + 100,
                 tier = case when lifetime_points + 100 >= 3000 then 'platinum' when lifetime_points + 100 >= 1500 then 'gold'
                             when lifetime_points + 100 >= 500 then 'silver' else 'bronze' end,
                 updated_at = now()
           where id = referrer_row.id;
          insert into public.store_referrals (referrer_account_id, referred_account_id, qualifying_order_id, referral_code)
          values (referrer_row.id, account_row.id, p_order_id, o.referral_code);
          insert into public.store_loyalty_ledger (account_id, order_id, points, event_type, description)
          values (account_row.id, p_order_id, 50, 'referral_bonus', 'New customer referral bonus'),
                 (referrer_row.id, p_order_id, 100, 'referral_bonus', 'Successful referral bonus');
        end if;
      end if;
    end if;
  end if;

  return true;
end;
$$;
revoke all on function public.confirm_paid_order_and_decrement_stock(uuid, text, text) from public, anon, authenticated;
grant execute on function public.confirm_paid_order_and_decrement_stock(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Cancellation with inventory restock (server / admin only)
-- ---------------------------------------------------------------------------
create or replace function public.cancel_store_order(p_order_id uuid, p_reason text, p_actor uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.store_orders%rowtype;
  item jsonb;
  pid uuid;
  vid uuid;
  qty integer;
  new_stock integer;
  r public.store_loyalty_redemptions%rowtype;
begin
  select * into o from public.store_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return true; end if;
  if o.status in ('shipped', 'out_for_delivery', 'delivered', 'returned') then
    raise exception 'Orders that have shipped cannot be cancelled';
  end if;

  -- Return stock that a paid order removed.
  if exists (select 1 from public.store_stock_adjustments where order_id = p_order_id and restocked_at is null) then
    for item in select value from jsonb_array_elements(o.items) loop
      pid := (item ->> 'product_id')::uuid;
      vid := nullif(item ->> 'variant_id', '')::uuid;
      qty := (item ->> 'quantity')::integer;
      if vid is not null then
        update public.product_variants set stock_quantity = stock_quantity + qty where id = vid
          returning stock_quantity into new_stock;
      else
        update public.products set stock_quantity = stock_quantity + qty where id = pid
          returning stock_quantity into new_stock;
      end if;
      if found then
        update public.products set sales_count = greatest(0, sales_count - qty) where id = pid;
        insert into public.store_inventory_logs
          (product_id, variant_id, product_name, adjustment, previous_stock, new_stock, reason, changed_by, event_type, order_id)
        values (pid, vid, coalesce(item ->> 'name', 'Product'), qty, new_stock - qty, new_stock,
                'Cancelled order #' || o.order_number, p_actor, 'cancellation_restock', p_order_id);
      end if;
    end loop;
    update public.store_stock_adjustments set restocked_at = now() where order_id = p_order_id;
  end if;

  -- Give reserved/consumed loyalty points back to the customer.
  select * into r from public.store_loyalty_redemptions where order_id = p_order_id for update;
  if found and r.status in ('reserved', 'consumed') then
    update public.store_loyalty_accounts set points_balance = points_balance + r.points, updated_at = now() where id = r.account_id;
    update public.store_loyalty_redemptions set status = 'released', updated_at = now() where id = r.id;
    insert into public.store_loyalty_ledger (account_id, order_id, points, event_type, description)
    values (r.account_id, p_order_id, r.points, 'redemption_release', 'Points returned for cancelled order #' || o.order_number);
  end if;

  if o.payment_status <> 'paid' then
    perform public.release_promo_usage_for_order(p_order_id);
  end if;

  update public.store_orders
     set status = 'cancelled', cancelled_at = now(),
         cancellation_reason = left(nullif(trim(coalesce(p_reason, '')), ''), 500),
         loyalty_redemption_status = case when r.id is not null then 'released' else loyalty_redemption_status end
   where id = p_order_id;
  return true;
end;
$$;
revoke all on function public.cancel_store_order(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.cancel_store_order(uuid, text, uuid) to service_role;

-- Marks an unpaid order as failed and releases its reservations.
create or replace function public.mark_store_order_payment_failed(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare o public.store_orders%rowtype;
begin
  select * into o from public.store_orders where id = p_order_id for update;
  if not found then return false; end if;
  if o.payment_status <> 'pending' then return false; end if;
  perform public.release_store_loyalty_redemption(p_order_id, null);
  perform public.release_promo_usage_for_order(p_order_id);
  update public.store_orders set payment_status = 'failed' where id = p_order_id;
  return true;
end;
$$;
revoke all on function public.mark_store_order_payment_failed(uuid) from public, anon, authenticated;
grant execute on function public.mark_store_order_payment_failed(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Refunds: reserve the amount first (prevents over-refunding under concurrency),
-- then record the gateway result.
-- ---------------------------------------------------------------------------
create or replace function public.begin_store_refund(p_order_id uuid, p_amount_paise integer, p_reason text, p_actor uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.store_orders%rowtype;
  committed integer;
  refund_id uuid;
begin
  select * into o from public.store_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.payment_status not in ('paid', 'partially_refunded') or o.razorpay_payment_id is null then
    raise exception 'Only paid orders can be refunded';
  end if;
  if p_amount_paise is null or p_amount_paise < 100 then raise exception 'Refund amount must be at least Rs 1'; end if;
  select coalesce(sum(amount_paise), 0) into committed from public.refunds
   where order_id = p_order_id and status in ('pending', 'processed');
  if committed + p_amount_paise > o.payable_paise then
    raise exception 'Refund exceeds the amount paid (already refunded: % paise)', committed;
  end if;
  insert into public.refunds (order_id, razorpay_payment_id, amount_paise, reason, created_by)
  values (p_order_id, o.razorpay_payment_id, p_amount_paise, left(p_reason, 500), p_actor)
  returning id into refund_id;
  return refund_id;
end;
$$;

create or replace function public.complete_store_refund(p_refund_id uuid, p_razorpay_refund_id text, p_status text, p_error text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  rf public.refunds%rowtype;
  o public.store_orders%rowtype;
  total integer;
begin
  if p_status not in ('pending', 'processed', 'failed') then raise exception 'Invalid refund status'; end if;
  select * into rf from public.refunds where id = p_refund_id for update;
  if not found then raise exception 'Refund not found'; end if;
  select * into o from public.store_orders where id = rf.order_id for update;
  update public.refunds
     set razorpay_refund_id = coalesce(p_razorpay_refund_id, razorpay_refund_id),
         status = p_status, error_message = left(p_error, 500)
   where id = p_refund_id;
  select coalesce(sum(amount_paise), 0) into total from public.refunds
   where order_id = rf.order_id and status in ('pending', 'processed');
  update public.store_orders
     set refunded_paise = total,
         payment_status = case when total <= 0 then 'paid'
                               when total >= o.payable_paise then 'refunded'
                               else 'partially_refunded' end
   where id = rf.order_id;
  return true;
end;
$$;
revoke all on function public.begin_store_refund(uuid, integer, text, uuid) from public, anon, authenticated;
revoke all on function public.complete_store_refund(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.begin_store_refund(uuid, integer, text, uuid) to service_role;
grant execute on function public.complete_store_refund(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Fixed-window rate limiting shared by all serverless instances.
-- ---------------------------------------------------------------------------
create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update
    set count = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rl.count + 1 end,
        window_start = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then now() else rl.window_start end
  returning count into current_count;
  -- Opportunistic cleanup of stale keys.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return current_count <= p_limit;
end;
$$;
revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Catalogue search (runs with the caller's rights, so RLS limits it to
-- published products).
-- ---------------------------------------------------------------------------
create or replace function public.search_products(p_query text, p_limit integer default 8)
returns table (id uuid, slug text, name text, price_paise integer, compare_at_price_paise integer,
               stock_quantity integer, category_name text, image_url text, rank real)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select left(trim(coalesce(p_query, '')), 80) as text
  ), tsq as (
    select case when (select text from q) = '' then null
                else websearch_to_tsquery('simple', (select text from q)) end as query
  )
  select p.id, p.slug, p.name, p.price_paise, p.compare_at_price_paise, p.stock_quantity,
         c.name,
         (select i.image_url from public.product_images i where i.product_id = p.id
           order by i.is_primary desc, i.sort_order limit 1),
         (coalesce(ts_rank(p.search_vector, (select query from tsq)), 0)
           + extensions.similarity(p.name, (select text from q)))::real as rank
    from public.products p
    left join public.product_categories c on c.id = p.category_id
   where p.is_active
     and (select text from q) <> ''
     and (
       p.search_vector @@ (select query from tsq)
       or p.name operator(extensions.%) (select text from q)
       or p.name ilike '%' || replace(replace(replace((select text from q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or c.name ilike '%' || replace(replace(replace((select text from q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
     )
   order by rank desc, p.sales_count desc, p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 8), 48));
$$;
grant execute on function public.search_products(text, integer) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Customer order access: by account (user_id) or verified phone number.
-- ---------------------------------------------------------------------------
drop function if exists public.get_my_store_orders();
create function public.get_my_store_orders()
returns table (
  id uuid, order_number bigint, customer_name text, phone text, items jsonb,
  subtotal_paise integer, discount_paise integer, loyalty_discount_paise integer,
  loyalty_points_redeemed integer, shipping_paise integer, payable_paise integer, refunded_paise integer,
  coupon_code text, status text, payment_status text, tracking_carrier text, tracking_number text,
  tracking_url text, shipping_address jsonb, address text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.order_number, o.customer_name, o.phone, o.items, o.subtotal_paise,
         coalesce(o.discount_paise, 0), coalesce(o.loyalty_discount_paise, 0), coalesce(o.loyalty_points_redeemed, 0),
         o.shipping_paise, o.payable_paise, o.refunded_paise, o.coupon_code, o.status, o.payment_status,
         o.tracking_carrier, o.tracking_number, o.tracking_url, o.shipping_address, o.address, o.created_at
    from public.store_orders o
   where auth.uid() is not null
     and o.source = 'checkout'
     and (
       o.user_id = auth.uid()
       or (
         length(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g')) >= 10
         and right(regexp_replace(coalesce(o.phone, ''), '[^0-9]', '', 'g'), 10)
             = right(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g'), 10)
       )
     )
   order by o.created_at desc
   limit 100
$$;
revoke all on function public.get_my_store_orders() from public, anon;
grant execute on function public.get_my_store_orders() to authenticated;

-- Guest order tracking: order number + matching phone (last 10 digits) or email.
create or replace function public.track_store_order(p_order_number bigint, p_contact text)
returns table (order_number bigint, status text, payment_status text, created_at timestamptz,
               shipped_at timestamptz, delivered_at timestamptz, tracking_carrier text,
               tracking_number text, tracking_url text, item_count integer, payable_paise integer)
language sql stable security definer set search_path = '' as $$
  select o.order_number, o.status, o.payment_status, o.created_at, o.shipped_at, o.delivered_at,
         o.tracking_carrier, o.tracking_number, o.tracking_url,
         (select coalesce(sum((i ->> 'quantity')::integer), 0)::integer from jsonb_array_elements(o.items) i),
         o.payable_paise
    from public.store_orders o
   where o.order_number = p_order_number
     and length(trim(coalesce(p_contact, ''))) >= 5
     and (
       lower(trim(o.email)) = lower(trim(p_contact))
       or (length(regexp_replace(p_contact, '[^0-9]', '', 'g')) >= 10
           and right(regexp_replace(o.phone, '[^0-9]', '', 'g'), 10) = right(regexp_replace(p_contact, '[^0-9]', '', 'g'), 10))
     )
   limit 1
$$;
revoke all on function public.track_store_order(bigint, text) from public, anon, authenticated;
grant execute on function public.track_store_order(bigint, text) to service_role;

-- ---------------------------------------------------------------------------
-- Audit log for every admin change made through the browser (RLS-protected
-- tables). Server-side admin actions write their own entries.
-- ---------------------------------------------------------------------------
create or replace function public.log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else null end;
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else null end;
  row_id text;
  details jsonb;
begin
  if actor is null then
    return coalesce(new, old);
  end if;
  row_id := coalesce(new_row ->> 'id', old_row ->> 'id', new_row ->> 'key', old_row ->> 'key',
                     new_row ->> 'slug', old_row ->> 'slug', new_row ->> 'product_id', old_row ->> 'product_id');
  if tg_op = 'UPDATE' then
    select jsonb_build_object('changed', coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)) into details
      from jsonb_each(new_row - 'search_vector' - 'updated_at') n
     where old_row -> n.key is distinct from n.value;
  elsif tg_op = 'DELETE' then
    details := jsonb_build_object('deleted', old_row - 'search_vector');
  else
    details := jsonb_build_object('created', new_row - 'search_vector');
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (actor, lower(tg_op), tg_table_name, row_id, details);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['products','product_categories','product_images','product_variants','product_collections',
                           'promo_codes','banners','site_settings','content_pages','reviews']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_admin_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_admin_change()',
                   t || '_admin_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Products with variants: products.stock_quantity mirrors the total stock of
-- their active variants, so listing filters and availability badges stay
-- correct with a single column.
-- ---------------------------------------------------------------------------
create or replace function public.sync_product_stock_from_variants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare target uuid := coalesce(new.product_id, old.product_id);
begin
  if exists (select 1 from public.product_variants where product_id = target) then
    update public.products
       set stock_quantity = (select coalesce(sum(stock_quantity), 0) from public.product_variants
                              where product_id = target and is_active)
     where id = target;
  end if;
  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products
       set stock_quantity = (select coalesce(sum(stock_quantity), 0) from public.product_variants
                              where product_id = old.product_id and is_active)
     where id = old.product_id;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists product_variants_sync_stock on public.product_variants;
create trigger product_variants_sync_stock after insert or update or delete on public.product_variants
  for each row execute function public.sync_product_stock_from_variants();
