-- Orders: one server-side price calculation, stock held at order time, per-item fulfilment by seller,
-- enforced status transitions, returns, refunds and seller settlements.

---------------------------------------------------------------- stock: every change is logged by trigger
alter table public.store_inventory_logs add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
create index if not exists store_inventory_logs_product_idx on public.store_inventory_logs(product_id,created_at desc);
create function public.log_stock_change() returns trigger language plpgsql security definer set search_path='' as $$
declare v_name text; v_pid uuid; v_vid uuid; was int:=case when tg_op='INSERT' then 0 else old.stock_quantity end;
begin
  if was=new.stock_quantity then return null; end if;
  if tg_table_name='products' then
    if exists(select 1 from public.product_variants where product_id=new.id) then return null; end if;
    v_pid:=new.id; v_name:=new.name;
  else
    v_pid:=new.product_id; v_vid:=new.id; select p.name||' ('||concat_ws(', ',new.colour,new.size)||')' into v_name from public.products p where p.id=new.product_id;
  end if;
  insert into public.store_inventory_logs(product_id,variant_id,product_name,adjustment,previous_stock,new_stock,reason,changed_by,event_type,order_id)
  values(v_pid,v_vid,v_name,new.stock_quantity-was,was,new.stock_quantity,coalesce(nullif(current_setting('kc.reason',true),''),case when tg_op='INSERT' then 'Opening stock' else 'Edited in product form' end),
    auth.uid(),coalesce(nullif(current_setting('kc.event',true),''),'manual_adjustment'),nullif(current_setting('kc.order',true),'')::uuid);
  return null;
end $$;
create trigger products_log_stock after insert or update of stock_quantity on public.products for each row execute function public.log_stock_change();
create trigger variants_log_stock after insert or update of stock_quantity on public.product_variants for each row execute function public.log_stock_change();
drop policy if exists "Admins can view inventory history" on public.store_inventory_logs;
create policy "Staff or owning seller" on public.store_inventory_logs for select to authenticated using ((select public.has_perm('catalogue')) or (select public.has_perm('logistics')) or product_id in(select id from public.products where seller_id=(select public.my_seller_id())));

-- Internal: the only path that moves stock for orders and adjustments. Fails rather than going below zero.
create function public.move_stock(p_product uuid,p_variant uuid,p_delta int,p_reason text,p_event text,p_order uuid default null) returns int
language plpgsql security definer set search_path='' as $$
declare n int;
begin
  perform set_config('kc.reason',p_reason,true),set_config('kc.event',p_event,true),set_config('kc.order',coalesce(p_order::text,''),true),set_config('kc.internal','on',true);
  if p_variant is not null then
    update public.product_variants set stock_quantity=stock_quantity+p_delta where id=p_variant and product_id=p_product and stock_quantity+p_delta>=0 returning stock_quantity into n;
  else
    update public.products set stock_quantity=stock_quantity+p_delta where id=p_product and stock_quantity+p_delta>=0
      and not exists(select 1 from public.product_variants where product_id=p_product) returning stock_quantity into n;
  end if;
  perform set_config('kc.reason','',true),set_config('kc.event','',true),set_config('kc.order','',true),set_config('kc.internal','',true);
  return n; -- null means there was not enough stock
end $$;
create function public.adjust_stock(p_product uuid,p_variant uuid,p_delta int,p_reason text) returns int language plpgsql security definer set search_path='' as $$
declare n int;
begin
  if not public.can_edit_product(p_product) and not public.has_perm('logistics') then raise exception 'You cannot change this product''s stock.' using errcode='42501'; end if;
  if coalesce(p_delta,0)=0 or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Enter a quantity and a reason.'; end if;
  n:=public.move_stock(p_product,p_variant,p_delta,trim(p_reason),'manual_adjustment');
  if n is null then raise exception 'Stock cannot go below zero.'; end if;
  return n;
end $$;
-- Same signature the existing admin screen calls.
create or replace function public.adjust_store_inventory(p_product_id uuid,p_adjustment integer,p_reason text) returns integer
language sql security definer set search_path='' as $$ select public.adjust_stock(p_product_id,null,p_adjustment,p_reason) $$;

---------------------------------------------------------------- order header
do $$ declare r record; begin
  for r in select c.conname from pg_constraint c where c.conrelid='public.store_orders'::regclass and c.contype='c' and pg_get_constraintdef(c.oid) ~ '\m(status|payment_status)\M' loop
    execute format('alter table public.store_orders drop constraint %I',r.conname); end loop;
end $$;
alter table public.store_orders drop constraint if exists store_orders_items_check;
alter table public.store_orders add constraint store_orders_items_check check (jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 50);
alter table public.store_orders
  add column if not exists updated_at timestamptz not null default now(),
  add column user_id uuid references auth.users(id) on delete set null,
  add column payment_method text not null default 'razorpay' check (payment_method in ('razorpay','cod','enquiry')),
  add column shipping_address jsonb, add column delivery_option text not null default 'standard' check (delivery_option in ('standard','express')),
  add column shipping_paise integer not null default 0, add column cod_fee_paise integer not null default 0, add column gift_wrap_paise integer not null default 0,
  add column gift_message text, add column total_paise integer,
  add column estimate_min date, add column estimate_max date,
  add column stock_held boolean not null default false, add column hold_expires_at timestamptz,
  add column idempotency_key text unique, add column access_token uuid not null default gen_random_uuid(),
  add constraint store_orders_status_check check (status in ('new','confirmed','processing','packed','shipped','delivered','cancelled','returned')) not valid,
  add constraint store_orders_payment_status_check check (payment_status in ('pending','paid','failed','cod_due','partially_refunded','refunded','cancelled')) not valid;
create index store_orders_user_idx on public.store_orders(user_id,created_at desc);
create index store_orders_hold_idx on public.store_orders(hold_expires_at) where stock_held and payment_status='pending';
create index if not exists store_orders_razorpay_idx on public.store_orders(razorpay_order_id);
create index store_orders_created_idx on public.store_orders(created_at desc);

create table public.order_status_transitions (from_status text not null,to_status text not null,primary key(from_status,to_status));
insert into public.order_status_transitions values
 ('pending','confirmed'),('pending','cancelled'),('confirmed','processing'),('confirmed','packed'),('confirmed','cancelled'),('processing','packed'),('processing','cancelled'),
 ('packed','ready_for_dispatch'),('packed','shipped'),('packed','cancelled'),('ready_for_dispatch','shipped'),('ready_for_dispatch','cancelled'),
 ('shipped','out_for_delivery'),('shipped','delivered'),('out_for_delivery','delivered'),('out_for_delivery','shipped'),
 ('delivered','return_requested'),('return_requested','return_approved'),('return_requested','delivered'),('return_approved','return_picked_up'),
 ('return_picked_up','returned'),('returned','refund_processing'),('refund_processing','refunded'),('returned','replaced');
create table public.store_order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade,
  seller_id uuid not null references public.sellers(id), product_id uuid references public.products(id) on delete set null, variant_id uuid references public.product_variants(id) on delete set null,
  name text not null, variant_title text, image_url text,
  unit_price_paise integer not null, mrp_paise integer, quantity integer not null check (quantity>0),
  discount_paise integer not null default 0, net_paise integer not null, -- net: what the customer paid for this line, after its share of discounts
  commission_bps integer not null, gst_bps integer not null default 0, hsn_code text, return_days integer not null default 7,
  status text not null default 'pending', delivered_at timestamptz, updated_at timestamptz not null default now()
);
create index store_order_items_order_idx on public.store_order_items(order_id);
create index store_order_items_seller_idx on public.store_order_items(seller_id,status);
create index store_order_items_product_idx on public.store_order_items(product_id);
create table public.order_events (
  id bigint generated always as identity primary key, order_id uuid not null references public.store_orders(id) on delete cascade,
  item_id uuid references public.store_order_items(id) on delete cascade, status text not null, note text, actor_id uuid, created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events(order_id,id);

create function public.order_item_guard() returns trigger language plpgsql set search_path='' as $$
begin
  if new.status is distinct from old.status and current_setting('kc.reopen',true) is distinct from 'on' and not exists(select 1 from public.order_status_transitions where from_status=old.status and to_status=new.status) then
    raise exception 'An item that is % cannot become %.',replace(old.status,'_',' '),replace(new.status,'_',' '); end if;
  new.updated_at:=now(); if new.status='delivered' and old.status<>'return_requested' then new.delivered_at:=now(); end if;
  return new;
end $$;
create trigger order_item_guard before update on public.store_order_items for each row execute function public.order_item_guard();
-- The order header summarises its items: it is as far along as its slowest active item.
create function public.order_item_rollup() returns trigger language plpgsql security definer set search_path='' as $$
declare s text;
begin
  if tg_op='UPDATE' and new.status is not distinct from old.status then return null; end if;
  insert into public.order_events(order_id,item_id,status,note,actor_id) values(new.order_id,new.id,new.status,nullif(current_setting('kc.note',true),''),auth.uid());
  select case when bool_and(status='cancelled') then 'cancelled'
    when bool_and(status in('cancelled','returned','refund_processing','refunded','replaced')) then 'returned'
    else (array['new','confirmed','processing','packed','shipped','delivered'])[1+min(case status when 'pending' then 0 when 'confirmed' then 1 when 'processing' then 2 when 'packed' then 3 when 'ready_for_dispatch' then 3 when 'shipped' then 4 when 'out_for_delivery' then 4
      when 'cancelled' then null when 'returned' then null when 'refund_processing' then null when 'refunded' then null when 'replaced' then null else 5 end)] end
  into s from public.store_order_items where order_id=new.order_id;
  update public.store_orders set status=s,updated_at=now() where id=new.order_id and status is distinct from s;
  return null;
end $$;
create trigger order_item_rollup after insert or update on public.store_order_items for each row execute function public.order_item_rollup();

---------------------------------------------------------------- payments, refunds, settlements
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, provider text not null,
  kind text not null check (kind in ('initiated','captured','failed','refund','cod_collected')), provider_ref text not null, amount_paise integer not null, detail text, created_at timestamptz not null default now(),
  unique(provider,kind,provider_ref)
);
create index payment_transactions_order_idx on public.payment_transactions(order_id);
create table public.refunds (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, item_id uuid references public.store_order_items(id) on delete set null,
  amount_paise integer not null check (amount_paise>0), reason text not null, status text not null default 'pending' check (status in ('pending','processing','processed','failed')),
  provider_ref text, error text, created_at timestamptz not null default now(), processed_at timestamptz
);
create unique index refunds_one_per_item on public.refunds(item_id) where item_id is not null;
create index refunds_status_idx on public.refunds(status,created_at);
create table public.settlements (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id), amount_paise integer not null check (amount_paise>0),
  reference text not null, paid_by uuid, paid_at timestamptz not null default now()
);
create table public.seller_ledger (
  id bigint generated always as identity primary key, seller_id uuid not null references public.sellers(id), item_id uuid references public.store_order_items(id) on delete set null, settlement_id uuid references public.settlements(id),
  kind text not null check (kind in ('sale','commission','sale_reversal','commission_reversal','payout','ad_spend')), amount_paise integer not null, available_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique(item_id,kind)
);
create index seller_ledger_seller_idx on public.seller_ledger(seller_id,available_at);

---------------------------------------------------------------- shipping
create table public.serviceable_pincodes (prefix text primary key check (prefix ~ '^[1-9][0-9]{0,5}$'),min_days int not null check (min_days>=0),max_days int not null,cod boolean not null default true,express boolean not null default false,is_active boolean not null default true,check (max_days>=min_days));
create table public.shipments (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, seller_id uuid not null references public.sellers(id), warehouse_id uuid references public.warehouses(id) on delete set null,
  provider text not null default 'manual', courier text not null, tracking_number text not null, tracking_url text check (tracking_url is null or tracking_url ~ '^https://'),
  status text not null default 'packed' check (status in ('packed','ready_for_dispatch','shipped','out_for_delivery','delivery_failed','delivered','cancelled')), delivery_attempts int not null default 0, proof_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index shipments_order_idx on public.shipments(order_id);
create table public.shipment_items (shipment_id uuid not null references public.shipments(id) on delete cascade,item_id uuid not null unique references public.store_order_items(id) on delete cascade,primary key(shipment_id,item_id));
create function public.check_pincode(p_pin text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.serviceable_pincodes%rowtype;
begin
  if p_pin !~ '^[1-9][0-9]{5}$' then return jsonb_build_object('valid',false); end if;
  if not exists(select 1 from public.serviceable_pincodes) then return jsonb_build_object('valid',true,'serviceable',true,'known',false,'cod',true,'express',false); end if;
  select * into r from public.serviceable_pincodes where p_pin like prefix||'%' order by length(prefix) desc limit 1;
  if r.prefix is null or not r.is_active then return jsonb_build_object('valid',true,'serviceable',false,'known',true); end if;
  return jsonb_build_object('valid',true,'serviceable',true,'known',true,'cod',r.cod,'express',r.express,'min_date',(now() at time zone 'Asia/Kolkata')::date+r.min_days,'max_date',(now() at time zone 'Asia/Kolkata')::date+r.max_days);
end $$;

---------------------------------------------------------------- coupons
alter table public.promo_codes
  add column if not exists scope text not null default 'all' check (scope in ('all','category','brand','product','seller')), add column if not exists scope_id uuid,
  add column if not exists first_order_only boolean not null default false, add column if not exists per_customer_limit integer check (per_customer_limit>0),
  add column if not exists funded_by text not null default 'platform' check (funded_by in ('platform','seller')), add column if not exists seller_id uuid references public.sellers(id) on delete cascade, add column if not exists description text;
drop policy if exists "Store admins can manage promo codes" on public.promo_codes;
create policy "Marketing or owning seller" on public.promo_codes for all to authenticated using ((select public.has_perm('marketing')) or seller_id=(select public.my_seller_id()))
  with check ((select public.has_perm('marketing')) or (seller_id=(select public.my_seller_id()) and scope='seller' and scope_id=seller_id and funded_by='seller'));

---------------------------------------------------------------- pricing (cart, checkout and place_order all use this one function)
create function public.price_cart(p jsonb,p_user uuid default null,p_phone text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  ship jsonb; cod jsonb; pin jsonb; promo public.promo_codes%rowtype; lines jsonb:='[]'; problems jsonb:='[]'; l record; v_code text:=nullif(upper(regexp_replace(coalesce(p->>'coupon',''),'\s','','g')),'');
  subtotal bigint:=0; mrp_total bigint:=0; eligible bigint:=0; discount bigint:=0; coupon_error text; shipping bigint:=0; cod_fee bigint:=0; gift bigint:=0; cod_ok boolean; express_ok boolean; n int:=0; phone10 text:=right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10);
begin
  select value into ship from public.store_settings where store_settings.key='shipping';
  select value into cod from public.store_settings where store_settings.key='cod';
  if jsonb_typeof(p->'items')<>'array' or jsonb_array_length(p->'items')>50 then raise exception 'Your bag could not be read.'; end if;
  cod_ok:=coalesce((cod->>'enabled')::boolean,false);
  for l in
    select i.pid,i.vid,sum(i.qty)::int qty,p2.id,p2.name,p2.slug,p2.seller_id,s.business_name,s.commission_bps,p2.brand_id,p2.category_id,p2.gst_bps,p2.hsn_code,p2.return_days,p2.cod_allowed,
      case when v.id is null then public.effective_price(p2) else case when v.price_paise is null then public.effective_price(p2) else v.price_paise end end unit,
      p2.price_paise list_price,p2.compare_at_price_paise mrp,case when v.id is null then p2.stock_quantity else v.stock_quantity end stock,nullif(concat_ws(', ',v.colour,v.size),'') vtitle,v.id found_variant,
      exists(select 1 from public.product_variants x where x.product_id=p2.id and x.is_active) has_variants,
      (select image_url from public.product_images m where m.product_id=p2.id order by is_primary desc,sort_order limit 1) image,public.product_is_live(p2.id) live
    from (select (e->>'product_id')::uuid pid,nullif(e->>'variant_id','')::uuid vid,greatest(1,least(coalesce((e->>'quantity')::int,1),100)) qty from jsonb_array_elements(p->'items') e) i
    left join public.products p2 on p2.id=i.pid left join public.sellers s on s.id=p2.seller_id left join public.product_variants v on v.id=i.vid and v.product_id=i.pid and v.is_active
    group by i.pid,i.vid,p2.id,s.id,v.id order by s.business_name,p2.name
  loop
    if l.id is null or not l.live or (l.vid is not null and l.found_variant is null) or (l.vid is null and l.has_variants) then
      problems:=problems||jsonb_build_object('product_id',l.pid,'variant_id',l.vid,'code','unavailable','message',coalesce(l.name,'An item')||case when l.live and l.has_variants and l.vid is null then ' needs a colour or size.' else ' is no longer available.' end); continue; end if;
    if l.stock<l.qty then problems:=problems||jsonb_build_object('product_id',l.pid,'variant_id',l.vid,'code','stock','available',l.stock,'message',case when l.stock=0 then l.name||' is sold out.' else 'Only '||l.stock||' left of '||l.name||'.' end); end if;
    if l.qty>10 then problems:=problems||jsonb_build_object('product_id',l.pid,'variant_id',l.vid,'code','limit','available',10,'message','You can order up to 10 of '||l.name||'.'); end if;
    subtotal:=subtotal+l.unit::bigint*l.qty; mrp_total:=mrp_total+greatest(coalesce(l.mrp,0),l.list_price,l.unit)::bigint*l.qty; cod_ok:=cod_ok and l.cod_allowed; n:=n+l.qty;
    lines:=lines||jsonb_build_object('product_id',l.pid,'variant_id',l.vid,'name',l.name,'slug',l.slug,'variant_title',l.vtitle,'image',l.image,'quantity',l.qty,'unit_price_paise',l.unit,'mrp_paise',greatest(coalesce(l.mrp,0),l.list_price,l.unit),'stock',l.stock,
      'seller_id',l.seller_id,'seller_name',l.business_name,'commission_bps',l.commission_bps,'gst_bps',l.gst_bps,'hsn_code',l.hsn_code,'return_days',l.return_days,'brand_id',l.brand_id,'category_id',l.category_id,'discount_paise',0);
  end loop;

  if v_code is not null then
    select * into promo from public.promo_codes c where c.code=v_code;
    if promo.id is null or not promo.is_active then coupon_error:='This code is not available.';
    elsif promo.starts_at>now() then coupon_error:='This code is not active yet.';
    elsif promo.ends_at<now() then coupon_error:='This code has expired.';
    elsif promo.usage_limit is not null and promo.usage_count>=promo.usage_limit then coupon_error:='This code has been fully used.';
    elsif (promo.first_order_only or promo.per_customer_limit is not null) and p_user is null and phone10='' then coupon_error:='Sign in to use this code.';
    elsif promo.first_order_only and exists(select 1 from public.store_orders o where o.payment_status in('paid','cod_due','partially_refunded','refunded') and o.status<>'cancelled' and (o.user_id=p_user or (phone10<>'' and right(regexp_replace(o.phone,'\D','','g'),10)=phone10))) then coupon_error:='This code is for first orders only.';
    elsif promo.per_customer_limit is not null and (select count(*) from public.store_orders o where o.coupon_code=promo.code and o.status<>'cancelled' and (o.user_id=p_user or (phone10<>'' and right(regexp_replace(o.phone,'\D','','g'),10)=phone10)))>=promo.per_customer_limit then coupon_error:='You have already used this code.';
    else
      select coalesce(sum((x->>'unit_price_paise')::bigint*(x->>'quantity')::int),0) into eligible from jsonb_array_elements(lines) x where promo.scope='all' or (promo.scope='product' and x->>'product_id'=promo.scope_id::text) or (promo.scope='brand' and x->>'brand_id'=promo.scope_id::text)
        or (promo.scope='seller' and x->>'seller_id'=promo.scope_id::text) or (promo.scope='category' and exists(select 1 from public.product_categories c where c.id=(x->>'category_id')::uuid and promo.scope_id in(c.id,c.parent_id)));
      if eligible=0 then coupon_error:='This code does not apply to anything in your bag.';
      elsif eligible<promo.min_order_paise then coupon_error:='Add ₹'||ceil((promo.min_order_paise-eligible)/100.0)||' more to use this code.';
      else
        discount:=case promo.discount_type when 'percent' then eligible*promo.discount_value/100 else promo.discount_value end;
        discount:=least(discount,coalesce(promo.max_discount_paise,discount),eligible);
        -- Spread the discount over eligible lines by value; the last line takes the rounding.
        with x as (select ord,e,(e->>'unit_price_paise')::bigint*(e->>'quantity')::int v,(promo.scope='all' or (promo.scope='product' and e->>'product_id'=promo.scope_id::text) or (promo.scope='brand' and e->>'brand_id'=promo.scope_id::text) or (promo.scope='seller' and e->>'seller_id'=promo.scope_id::text)
             or (promo.scope='category' and exists(select 1 from public.product_categories c where c.id=(e->>'category_id')::uuid and promo.scope_id in(c.id,c.parent_id)))) ok from jsonb_array_elements(lines) with ordinality t(e,ord)),
        c as (select ord,e,ok,case when ok then div(discount*sum(v) filter(where ok) over(order by ord),eligible)::bigint else 0 end cum from x),
        d as (select ord,e,case when ok then cum-coalesce(max(cum) over(order by ord rows between unbounded preceding and 1 preceding),0) else 0 end share from c)
        select jsonb_agg(e||jsonb_build_object('discount_paise',share) order by ord) into lines from d;
      end if;
    end if;
  end if;

  pin:=public.check_pincode(coalesce(p->>'pincode',''));
  if nullif(p->>'pincode','') is not null then
    if not (pin->>'valid')::boolean then problems:=problems||jsonb_build_object('code','pincode','message','Enter a valid 6-digit PIN code.');
    elsif not (pin->>'serviceable')::boolean then problems:=problems||jsonb_build_object('code','pincode','message','We do not deliver to this PIN code yet.'); end if;
    cod_ok:=cod_ok and coalesce((pin->>'cod')::boolean,false);
  end if;
  express_ok:=(ship->>'express_paise') is not null and coalesce((pin->>'express')::boolean,false);
  if p->>'delivery'='express' and express_ok then shipping:=(ship->>'express_paise')::int;
  elsif (ship->>'free_above_paise') is null or subtotal-discount<(ship->>'free_above_paise')::int then shipping:=coalesce((ship->>'standard_paise')::int,0); end if;
  if coalesce((p->>'gift_wrap')::boolean,false) then gift:=coalesce((ship->>'gift_wrap_paise')::int,0); end if;
  cod_ok:=cod_ok and subtotal-discount<=coalesce((cod->>'max_order_paise')::int,0);
  if p->>'payment_method'='cod' and cod_ok then cod_fee:=coalesce((cod->>'fee_paise')::int,0); end if;
  if n=0 then shipping:=0; gift:=0; end if;
  return jsonb_build_object('lines',lines,'problems',problems,'count',n,'mrp_paise',mrp_total,'subtotal_paise',subtotal,'discount_paise',discount,'coupon',case when coupon_error is null then promo.code end,'coupon_error',coupon_error,
    'shipping_paise',shipping,'cod_fee_paise',cod_fee,'gift_wrap_paise',gift,'total_paise',subtotal-discount+shipping+gift+cod_fee,
    'cod_available',cod_ok,'express_available',express_ok,'free_above_paise',ship->'free_above_paise','express_paise',ship->'express_paise','standard_paise',ship->'standard_paise','gift_wrap_price_paise',ship->'gift_wrap_paise','cod_fee_setting_paise',cod->'fee_paise','delivery',pin);
end $$;

---------------------------------------------------------------- loyalty
alter table public.store_loyalty_ledger drop constraint if exists store_loyalty_ledger_event_type_check;
alter table public.store_loyalty_ledger add constraint store_loyalty_ledger_event_type_check check (event_type in ('order_reward','admin_adjustment','redemption','redemption_reserve','redemption_release','refund_reversal','referral'));
create function public.phone10(p text) returns text language sql immutable set search_path='' as $$ select right(regexp_replace(coalesce(p,''),'\D','','g'),10) $$;
create function public.loyalty_tier(p int) returns text language sql immutable set search_path='' as $$ select case when p>=3000 then 'platinum' when p>=1500 then 'gold' when p>=500 then 'silver' else 'bronze' end $$;
create function public.add_points(p_account uuid,p_points int,p_kind text,p_order uuid,p_note text) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.store_loyalty_accounts set points_balance=greatest(0,points_balance+p_points),lifetime_points=lifetime_points+case when p_kind in('order_reward','referral') then p_points else 0 end,
    tier=public.loyalty_tier(lifetime_points+case when p_kind in('order_reward','referral') then p_points else 0 end),updated_at=now() where id=p_account;
  insert into public.store_loyalty_ledger(account_id,order_id,points,event_type,description) values(p_account,p_order,p_points,p_kind,p_note);
end $$;
-- 10 points = Re 1, up to 20% of the order after promotions. The deduction is reversible until payment.
drop function if exists public.reserve_store_loyalty_points(uuid,text,integer);
create function public.reserve_store_loyalty_points(p_order_id uuid,p_phone text,p_requested_points integer) returns table(points_redeemed integer,discount_paise integer)
language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype; a public.store_loyalty_accounts%rowtype; pts int;
begin
  select * into o from public.store_orders where id=p_order_id for update;
  select * into a from public.store_loyalty_accounts x where public.phone10(x.phone)=public.phone10(p_phone) order by x.created_at limit 1 for update;
  if a.id is null then raise exception 'There are no reward points on this mobile number.'; end if;
  pts:=least(p_requested_points,a.points_balance,(o.subtotal_paise-coalesce(o.discount_paise,0))/50); pts:=pts-pts%10;
  if pts<10 then raise exception 'Redeem at least 10 points.'; end if;
  insert into public.store_loyalty_redemptions(order_id,account_id,phone,points,discount_paise) values(p_order_id,a.id,a.phone,pts,pts*10);
  perform public.add_points(a.id,-pts,'redemption',p_order_id,'Used on order #'||o.order_number);
  update public.store_orders set loyalty_points_redeemed=pts,loyalty_discount_paise=pts*10,loyalty_redemption_status='reserved' where id=p_order_id;
  return query select pts,pts*10;
end $$;
create or replace function public.release_store_loyalty_redemption(p_order_id uuid,p_razorpay_order_id text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.store_loyalty_redemptions%rowtype; o public.store_orders%rowtype;
begin
  select * into o from public.store_orders where id=p_order_id for update;
  if o.id is null or o.payment_status in('paid','partially_refunded','refunded') or (p_razorpay_order_id is not null and o.razorpay_order_id is distinct from p_razorpay_order_id) then return false; end if;
  update public.store_loyalty_redemptions set status='released',updated_at=now() where order_id=p_order_id and status='reserved' returning * into r;
  if r.id is not null then
    perform public.add_points(r.account_id,r.points,'redemption_release',p_order_id,'Returned from order #'||o.order_number);
    update public.store_orders set loyalty_redemption_status='released' where id=p_order_id;
  end if;
  return true;
end $$;
create function public.award_order_loyalty(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype; a public.store_loyalty_accounts%rowtype; earned int; is_new boolean; ph text;
begin
  select * into o from public.store_orders where id=p_order;
  ph:=public.phone10(o.phone);
  if length(ph)<10 or exists(select 1 from public.store_loyalty_ledger where order_id=p_order and event_type='order_reward') then return; end if;
  select * into a from public.store_loyalty_accounts x where public.phone10(x.phone)=ph order by x.created_at limit 1 for update;
  is_new:=a.id is null;
  if is_new then insert into public.store_loyalty_accounts(phone,customer_name,email) values(ph,o.customer_name,o.email) returning * into a; end if;
  earned:=greatest(0,(o.subtotal_paise-coalesce(o.discount_paise,0)-coalesce(o.loyalty_discount_paise,0))/10000);
  if earned>0 then perform public.add_points(a.id,earned,'order_reward',p_order,'Reward for order #'||o.order_number); end if;
  if is_new and o.referrer_account_id is not null and o.referrer_account_id<>a.id then
    insert into public.store_referrals(referrer_account_id,referred_account_id,qualifying_order_id,referral_code) values(o.referrer_account_id,a.id,p_order,o.referral_code) on conflict do nothing;
    if found then
      perform public.add_points(a.id,50,'referral',p_order,'Welcome bonus from a friend''s code');
      perform public.add_points(o.referrer_account_id,100,'referral',p_order,'Your friend placed their first order');
    end if;
  end if;
end $$;

---------------------------------------------------------------- placing an order (server only)
create function public.place_order(p jsonb,p_user uuid default null,p_verified_phone text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare q jsonb; o public.store_orders%rowtype; l jsonb; method text:=coalesce(p->>'payment_method','razorpay'); a jsonb:=p->'address'; v_referrer uuid; share int; left_over int; is_cod boolean:=method='cod'; pts int:=coalesce((p->>'redeem_points')::int,0);
begin
  if length(coalesce(p->>'idempotency_key',''))<16 then raise exception 'Missing order key.'; end if;
  -- Two taps on "Place order" send the same key: the second waits here, then receives the first order.
  perform pg_advisory_xact_lock(hashtextextended(p->>'idempotency_key',0));
  select * into o from public.store_orders where idempotency_key=p->>'idempotency_key';
  if o.id is not null then return jsonb_build_object('id',o.id,'order_number',o.order_number,'total_paise',o.total_paise,'access_token',o.access_token,'payment_method',o.payment_method,'razorpay_order_id',o.razorpay_order_id,'payment_status',o.payment_status,'status',o.status,'existing',true); end if;
  if method not in('razorpay','cod') then raise exception 'Choose a payment method.'; end if;
  if length(trim(coalesce(a->>'name','')))<2 or public.phone10(a->>'phone') !~ '^[6-9][0-9]{9}$' or length(trim(coalesce(a->>'line1','')))<5 or length(trim(coalesce(a->>'city','')))<2 or length(trim(coalesce(a->>'state','')))<2 then raise exception 'Check the delivery name, mobile number and address.'; end if;
  -- Lock in id order so concurrent orders cannot deadlock, then price with the locked rows.
  perform 1 from public.products where id in(select (e->>'product_id')::uuid from jsonb_array_elements(p->'items') e) order by id for update;
  q:=public.price_cart(p||jsonb_build_object('pincode',a->>'pincode'),p_user,coalesce(p_verified_phone,a->>'phone'));
  if jsonb_array_length(q->'problems')>0 then raise exception '%',q->'problems'->0->>'message'; end if;
  if (q->>'count')::int=0 then raise exception 'Your bag is empty.'; end if;
  if q->>'coupon_error' is not null then raise exception '%',q->>'coupon_error'; end if;
  if nullif(a->>'pincode','') is null then raise exception 'Enter a valid 6-digit PIN code.'; end if;
  if p->>'expected_total_paise' is not null and (p->>'expected_total_paise')::bigint<>(q->>'total_paise')::bigint then raise exception 'A price in your bag has changed. Check the new total and try again.' using errcode='KC001'; end if;
  if is_cod and not (q->>'cod_available')::boolean then raise exception 'Cash on delivery is not available for this order.'; end if;
  if nullif(p->>'referral_code','') is not null then
    select referrer_account_id into v_referrer from public.validate_store_referral_code(p->>'referral_code',public.phone10(a->>'phone'));
    if v_referrer is null then raise exception 'This referral code cannot be used with this mobile number.'; end if;
  end if;
  insert into public.store_orders(user_id,customer_name,phone,email,address,shipping_address,customer_note,items,subtotal_paise,discount_paise,coupon_code,shipping_paise,cod_fee_paise,gift_wrap_paise,gift_message,total_paise,payment_method,
    delivery_option,estimate_min,estimate_max,status,payment_status,stock_held,hold_expires_at,idempotency_key,referral_code,referrer_account_id)
  values(p_user,trim(a->>'name'),public.phone10(a->>'phone'),nullif(trim(a->>'email'),''),concat_ws(E'\n',a->>'line1',nullif(a->>'line2',''),(a->>'city')||', '||(a->>'state')||' '||(a->>'pincode')),a,nullif(left(trim(p->>'note'),2500),''),
    (select jsonb_agg(jsonb_build_object('product_id',x->>'product_id','variant_id',x->>'variant_id','name',concat_ws(' - ',x->>'name',x->>'variant_title'),'quantity',(x->>'quantity')::int,'unit_price_paise',(x->>'unit_price_paise')::int)) from jsonb_array_elements(q->'lines') x),
    (q->>'subtotal_paise')::int,(q->>'discount_paise')::int,q->>'coupon',(q->>'shipping_paise')::int,(q->>'cod_fee_paise')::int,(q->>'gift_wrap_paise')::int,nullif(left(trim(p->>'gift_message'),300),''),(q->>'total_paise')::int,method,
    case when p->>'delivery'='express' and (q->>'express_available')::boolean then 'express' else 'standard' end,(q->'delivery'->>'min_date')::date,(q->'delivery'->>'max_date')::date,
    'new',case when is_cod then 'cod_due' else 'pending' end,true,case when is_cod then null else now()+make_interval(mins=>(select (value->>'hold_minutes')::int from public.store_settings where key='checkout')) end,
    p->>'idempotency_key',nullif(upper(p->>'referral_code'),''),v_referrer) returning * into o;
  if o.coupon_code is not null and not public.claim_promo_usage_for_order(o.id) then raise exception 'This code has been fully used.'; end if;
  if pts>0 then
    if p_verified_phone is null then raise exception 'Sign in with your mobile number to use reward points.'; end if;
    perform public.reserve_store_loyalty_points(o.id,p_verified_phone,pts);
    update public.store_orders set total_paise=total_paise-loyalty_discount_paise where id=o.id returning * into o;
  end if;
  left_over:=o.loyalty_discount_paise;
  for l in select value from jsonb_array_elements(q->'lines') with ordinality t(value,ord) order by ord loop
    if public.move_stock((l->>'product_id')::uuid,(l->>'variant_id')::uuid,-(l->>'quantity')::int,'Order #'||o.order_number,'sale',o.id) is null then raise exception '% just sold out.',l->>'name'; end if;
    share:=case when o.subtotal_paise=o.discount_paise then 0 else least(left_over,ceil(o.loyalty_discount_paise::numeric*((l->>'unit_price_paise')::int*(l->>'quantity')::int-(l->>'discount_paise')::int)/(o.subtotal_paise-o.discount_paise))::int) end; left_over:=left_over-share;
    insert into public.store_order_items(order_id,seller_id,product_id,variant_id,name,variant_title,image_url,unit_price_paise,mrp_paise,quantity,discount_paise,net_paise,commission_bps,gst_bps,hsn_code,return_days,status)
    values(o.id,(l->>'seller_id')::uuid,(l->>'product_id')::uuid,(l->>'variant_id')::uuid,l->>'name',l->>'variant_title',l->>'image',(l->>'unit_price_paise')::int,(l->>'mrp_paise')::int,(l->>'quantity')::int,(l->>'discount_paise')::int+share,
      (l->>'unit_price_paise')::int*(l->>'quantity')::int-(l->>'discount_paise')::int-share,(l->>'commission_bps')::int,(l->>'gst_bps')::int,l->>'hsn_code',(l->>'return_days')::int,'pending');
  end loop;
  if o.total_paise<100 and not is_cod then raise exception 'The order total must be at least ₹1.'; end if;
  if is_cod then perform public.order_confirmed(o.id); end if;
  return jsonb_build_object('id',o.id,'order_number',o.order_number,'total_paise',o.total_paise,'access_token',o.access_token,'payment_method',method,'payment_status',o.payment_status,'existing',false);
end $$;
create function public.order_confirmed(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype;
begin
  update public.store_order_items set status='confirmed' where order_id=p_order and status='pending';
  update public.store_orders set hold_expires_at=null where id=p_order returning * into o;
  perform set_config('kc.internal','on',true);
  update public.products p set sold_count=sold_count+i.q from (select product_id,sum(quantity) q from public.store_order_items where order_id=p_order and product_id is not null group by 1) i where p.id=i.product_id;
  perform set_config('kc.internal','',true);
  perform public.notify_user(o.user_id,'Order #'||o.order_number||' confirmed','We are getting it ready.','/account/orders/'||o.id);
  perform public.notify_user(s.owner_user_id,'New order #'||o.order_number,'Pack and dispatch your items.','/seller/orders') from public.sellers s where s.id in(select seller_id from public.store_order_items where order_id=p_order);
end $$;

-- Payment confirmation. Restores the reward, referral and inventory-log handling that migration 202611230003 dropped.
create or replace function public.confirm_paid_order_and_decrement_stock(p_order_id uuid,p_payment_id text,p_signature text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype; it record; short boolean:=false; amount int;
begin
  select * into o from public.store_orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.payment_status in('paid','partially_refunded','refunded') then return true; end if;
  amount:=coalesce(o.total_paise,o.subtotal_paise-coalesce(o.discount_paise,0)-coalesce(o.loyalty_discount_paise,0));
  insert into public.payment_transactions(order_id,provider,kind,provider_ref,amount_paise) values(o.id,'razorpay','captured',p_payment_id,amount) on conflict do nothing;
  if exists(select 1 from public.store_order_items where order_id=o.id) then
    if not o.stock_held then
      -- The hold expired before the money arrived: take the stock again if it is still there, otherwise refund in full.
      begin
        for it in select * from public.store_order_items where order_id=o.id order by product_id loop
          if public.move_stock(it.product_id,it.variant_id,-it.quantity,'Order #'||o.order_number,'sale',o.id) is null then raise exception 'short'; end if;
        end loop;
      exception when raise_exception then short:=true; end;
    end if;
    update public.store_orders set payment_status='paid',razorpay_payment_id=p_payment_id,razorpay_signature=coalesce(p_signature,razorpay_signature),hold_expires_at=null,stock_held=not short where id=o.id;
    if short then
      insert into public.refunds(order_id,amount_paise,reason) values(o.id,amount,'Paid after the items sold out');
      perform public.notify_user(o.user_id,'Order #'||o.order_number||' could not be completed','The items sold out before your payment arrived. A full refund has been started.','/account/orders/'||o.id);
      return true;
    end if;
    if o.status='cancelled' then
      perform set_config('kc.reopen','on',true);
      update public.store_order_items set status='pending' where order_id=o.id;
      perform set_config('kc.reopen','',true);
      -- The expired hold had returned the shopper's points; this order still uses them.
      if o.loyalty_redemption_status='released' then perform public.add_points(account_id,-points,'redemption',o.id,'Used on order #'||o.order_number) from public.store_loyalty_redemptions where order_id=o.id; end if;
    end if;
    perform public.order_confirmed(o.id);
  else
    -- Orders created before the marketplace upgrade.
    if not exists(select 1 from public.store_stock_adjustments where order_id=o.id) then
      if not public.claim_promo_usage_for_order(o.id) then raise exception 'Promotion is no longer available for this payment'; end if;
      for it in select (value->>'product_id')::uuid pid,(value->>'quantity')::int qty from jsonb_array_elements(o.items) loop
        if public.move_stock(it.pid,null,-it.qty,'Paid order #'||o.order_number,'sale',o.id) is null then raise exception 'Insufficient stock for product %',it.pid; end if;
      end loop;
    end if;
    update public.store_orders set payment_status='paid',status='confirmed',razorpay_payment_id=p_payment_id,razorpay_signature=coalesce(p_signature,razorpay_signature) where id=o.id;
  end if;
  insert into public.store_stock_adjustments(order_id,payment_id) values(o.id,p_payment_id) on conflict do nothing;
  update public.store_loyalty_redemptions set status='consumed',updated_at=now() where order_id=o.id and status='reserved';
  if found then update public.store_orders set loyalty_redemption_status='consumed' where id=o.id; end if;
  perform public.award_order_loyalty(o.id);
  return true;
end $$;

create function public.release_unpaid_order(p_order uuid,p_note text default 'Payment was not completed') returns boolean language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype; it record;
begin
  select * into o from public.store_orders where id=p_order for update;
  if o.id is null or o.payment_status not in('pending','failed') or not o.stock_held then return false; end if;
  for it in select * from public.store_order_items where order_id=o.id and status='pending' order by product_id loop
    if it.product_id is not null then perform public.move_stock(it.product_id,it.variant_id,it.quantity,'Released from order #'||o.order_number,'release',o.id); end if;
  end loop;
  perform public.release_store_loyalty_redemption(o.id,null); perform public.release_promo_usage_for_order(o.id);
  perform set_config('kc.note',p_note,true);
  update public.store_orders set stock_held=false,hold_expires_at=null,payment_status='cancelled' where id=o.id;
  update public.store_order_items set status='cancelled' where order_id=o.id and status='pending';
  perform set_config('kc.note','',true);
  return true;
end $$;
create function public.expire_unpaid_orders() returns integer language plpgsql security definer set search_path='' as $$
declare r record; n int:=0;
begin
  for r in select id from public.store_orders where stock_held and payment_status in('pending','failed') and hold_expires_at<now() order by hold_expires_at limit 100 for update skip locked loop
    if public.release_unpaid_order(r.id,'Payment window closed') then n:=n+1; end if; end loop;
  return n;
end $$;

---------------------------------------------------------------- fulfilment
create function public.can_manage_item(p_item uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.has_perm('orders') or public.has_perm('logistics') or exists(select 1 from public.store_order_items where id=p_item and seller_id=public.my_seller_id()) $$;
create function public.item_refund(p_item uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; extra int:=0; paid int; prior int; pts int;
begin
  select * into it from public.store_order_items where id=p_item; select * into o from public.store_orders where id=it.order_id for update;
  if o.payment_status not in('paid','partially_refunded') then return; end if;
  -- Delivery and gift charges go back only when nothing in the order was fulfilled.
  if not exists(select 1 from public.store_order_items where order_id=o.id and status<>'cancelled') then extra:=o.shipping_paise+o.gift_wrap_paise+o.cod_fee_paise; end if;
  select coalesce(sum(amount_paise) filter(where kind in('captured','cod_collected')),0) into paid from public.payment_transactions where order_id=o.id;
  select coalesce(sum(amount_paise),0) into prior from public.refunds where order_id=o.id;
  if least(it.net_paise+extra,paid-prior)>0 then insert into public.refunds(order_id,item_id,amount_paise,reason) values(o.id,it.id,least(it.net_paise+extra,paid-prior),p_reason) on conflict do nothing; end if;
  pts:=it.net_paise/10000;
  if pts>0 then perform public.add_points(x.account_id,-pts,'refund_reversal',o.id,'Reward returned for a refunded item') from (select account_id from public.store_loyalty_ledger where order_id=o.id and event_type='order_reward' limit 1) x; end if;
end $$;
create function public.cancel_order_item(p_item uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; staff boolean;
begin
  select * into it from public.store_order_items where id=p_item for update; select * into o from public.store_orders where id=it.order_id for update;
  if it.id is null then raise exception 'Order item not found.'; end if;
  staff:=public.can_manage_item(p_item);
  if not staff and (o.user_id is null or o.user_id is distinct from auth.uid()) then raise exception 'Order item not found.' using errcode='42501'; end if;
  if it.status not in('pending','confirmed','processing') and not (staff and it.status in('packed','ready_for_dispatch')) then raise exception 'This item is already % and can no longer be cancelled.',replace(it.status,'_',' '); end if;
  if o.payment_status='pending' then perform public.release_unpaid_order(o.id,coalesce(nullif(trim(p_reason),''),'Cancelled')); return; end if;
  perform set_config('kc.note',left(trim(coalesce(p_reason,'')),300),true);
  update public.store_order_items set status='cancelled' where id=p_item;
  perform set_config('kc.note','',true);
  if it.product_id is not null then perform public.move_stock(it.product_id,it.variant_id,it.quantity,'Cancelled from order #'||o.order_number,'cancellation',o.id); end if;
  perform public.item_refund(p_item,'Item cancelled');
  if o.payment_status='cod_due' then
    if not exists(select 1 from public.store_order_items where order_id=o.id and status<>'cancelled') then
      perform public.release_store_loyalty_redemption(o.id,null); perform public.release_promo_usage_for_order(o.id);
      update public.store_orders set payment_status='cancelled',stock_held=false,total_paise=0 where id=o.id;
    else update public.store_orders set total_paise=total_paise-it.net_paise where id=o.id; end if;
  end if;
  if staff then perform public.notify_user(o.user_id,it.name||' was cancelled',coalesce(nullif(trim(p_reason),''),'Contact support if you did not expect this.'),'/account/orders/'||o.id); perform public.audit('cancel','store_order_items',p_item::text,jsonb_build_object('reason',p_reason));
  else perform public.notify_user((select owner_user_id from public.sellers where id=it.seller_id),'Item cancelled in order #'||o.order_number,it.name,'/seller/orders'); end if;
end $$;
create function public.on_item_delivered(p_item uuid) returns void language plpgsql security definer set search_path='' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; fee int; gross int; due timestamptz;
begin
  select * into it from public.store_order_items where id=p_item; select * into o from public.store_orders where id=it.order_id;
  -- Platform-funded discounts are not taken from the seller; seller-funded ones are.
  gross:=it.unit_price_paise*it.quantity-case when exists(select 1 from public.promo_codes where code=o.coupon_code and funded_by='seller') then it.discount_paise else 0 end;
  fee:=gross::bigint*it.commission_bps/10000; due:=now()+make_interval(days=>it.return_days);
  insert into public.seller_ledger(seller_id,item_id,kind,amount_paise,available_at) values(it.seller_id,it.id,'sale',gross,due),(it.seller_id,it.id,'commission',-fee,due) on conflict do nothing;
  if o.payment_method='cod' and not exists(select 1 from public.store_order_items where order_id=o.id and status in('confirmed','processing','packed','ready_for_dispatch','shipped','out_for_delivery')) then
    insert into public.payment_transactions(order_id,provider,kind,provider_ref,amount_paise) values(o.id,'cod','cod_collected',o.id::text,o.total_paise) on conflict do nothing;
    update public.store_orders set payment_status='paid' where id=o.id and payment_status='cod_due';
    update public.store_loyalty_redemptions set status='consumed',updated_at=now() where order_id=o.id and status='reserved';
    perform public.award_order_loyalty(o.id);
  end if;
end $$;
create function public.advance_order_item(p_item uuid,p_status text,p_note text default null) returns void language plpgsql security definer set search_path='' as $$
declare o record;
begin
  if not public.can_manage_item(p_item) then raise exception 'You cannot update this order.' using errcode='42501'; end if;
  if p_status not in('processing','packed','ready_for_dispatch') then raise exception 'Use the shipment to record dispatch and delivery.'; end if;
  perform set_config('kc.note',coalesce(p_note,''),true);
  update public.store_order_items set status=p_status where id=p_item;
end $$;
create function public.create_shipment(p_items uuid[],p_courier text,p_tracking text,p_url text default null,p_warehouse uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare n int; oid uuid; sid uuid; ship uuid; i uuid;
begin
  foreach i in array p_items loop if not public.can_manage_item(i) then raise exception 'You cannot ship this order.' using errcode='42501'; end if; end loop;
  select count(distinct (order_id,seller_id)),min(order_id::text)::uuid,min(seller_id::text)::uuid into n,oid,sid from public.store_order_items where id=any(p_items);
  if n<>1 then raise exception 'A shipment holds items from one order and one seller.'; end if;
  if length(trim(coalesce(p_courier,'')))<2 or length(trim(coalesce(p_tracking,'')))<4 then raise exception 'Enter the courier and tracking number from the receipt.'; end if;
  if exists(select 1 from public.store_order_items where id=any(p_items) and status not in('packed','ready_for_dispatch')) then raise exception 'Pack every item before creating the shipment.'; end if;
  insert into public.shipments(order_id,seller_id,warehouse_id,courier,tracking_number,tracking_url,status) values(oid,sid,p_warehouse,trim(p_courier),trim(p_tracking),nullif(trim(p_url),''),'packed') returning id into ship;
  insert into public.shipment_items(shipment_id,item_id) select ship,unnest(p_items);
  perform public.update_shipment(ship,'shipped',null);
  return ship;
end $$;
create function public.update_shipment(p_id uuid,p_status text,p_note text default null) returns void language plpgsql security definer set search_path='' as $$
declare s public.shipments%rowtype; it record; o record;
begin
  select * into s from public.shipments where id=p_id for update;
  if s.id is null or not (public.has_perm('logistics') or public.has_perm('orders') or s.seller_id=public.my_seller_id() or auth.role()='service_role') then raise exception 'Shipment not found.' using errcode='42501'; end if;
  if not ((s.status='packed' and p_status='shipped') or (s.status in('shipped','delivery_failed') and p_status in('out_for_delivery','delivered','delivery_failed')) or (s.status='out_for_delivery' and p_status in('delivered','delivery_failed'))) then
    raise exception 'A shipment that is % cannot become %.',replace(s.status,'_',' '),replace(p_status,'_',' '); end if;
  if p_status='delivered' and length(trim(coalesce(p_note,'')))<2 then raise exception 'Record who received the parcel.'; end if;
  update public.shipments set status=p_status,updated_at=now(),delivery_attempts=delivery_attempts+case when p_status in('delivered','delivery_failed') then 1 else 0 end,proof_note=case when p_status='delivered' then trim(p_note) else proof_note end where id=p_id;
  perform set_config('kc.note',case when p_status='shipped' then s.courier||' '||s.tracking_number when p_status='delivery_failed' then 'Delivery attempt failed'||coalesce(': '||nullif(trim(p_note),''),'') else coalesce(p_note,'') end,true);
  for it in select i.id,i.status from public.shipment_items si join public.store_order_items i on i.id=si.item_id where si.shipment_id=p_id loop
    if p_status='delivery_failed' then if it.status='out_for_delivery' then update public.store_order_items set status='shipped' where id=it.id; end if;
    else update public.store_order_items set status=p_status where id=it.id; end if;
    if p_status='delivered' then perform public.on_item_delivered(it.id); end if;
  end loop;
  select id,user_id,order_number into o from public.store_orders where id=s.order_id;
  perform public.notify_user(o.user_id,'Order #'||o.order_number||case p_status when 'shipped' then ' is on its way' when 'out_for_delivery' then ' is out for delivery' when 'delivered' then ' was delivered' else ': delivery attempt failed' end,
    case when p_status='shipped' then s.courier||', tracking '||s.tracking_number end,'/account/orders/'||o.id);
end $$;

---------------------------------------------------------------- returns
create table public.return_requests (
  id uuid primary key default gen_random_uuid(), item_id uuid not null references public.store_order_items(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, seller_id uuid not null references public.sellers(id),
  kind text not null check (kind in ('return','replacement','exchange')), reason text not null, details text, photos text[] not null default '{}',
  status text not null default 'requested' check (status in ('requested','approved','rejected','picked_up','received','completed')), note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index return_requests_open on public.return_requests(item_id) where status<>'rejected';
create index return_requests_seller_idx on public.return_requests(seller_id,status);
create function public.request_return(p_item uuid,p_kind text,p_reason text,p_details text default null,p_photos text[] default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; rid uuid;
begin
  select * into it from public.store_order_items where id=p_item for update; select * into o from public.store_orders where id=it.order_id;
  if o.user_id is null or o.user_id is distinct from auth.uid() then raise exception 'Order item not found.' using errcode='42501'; end if;
  if it.status<>'delivered' then raise exception 'Only delivered items can be returned.'; end if;
  if it.return_days=0 then raise exception 'This item cannot be returned.'; end if;
  if it.delivered_at+make_interval(days=>it.return_days)<now() then raise exception 'The %-day return window for this item has closed.',it.return_days; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Choose a reason.'; end if;
  insert into public.return_requests(item_id,user_id,seller_id,kind,reason,details,photos) values(p_item,auth.uid(),it.seller_id,p_kind,trim(p_reason),nullif(trim(p_details),''),coalesce(p_photos,'{}')) returning id into rid;
  update public.store_order_items set status='return_requested' where id=p_item;
  update public.seller_ledger set available_at='infinity' where item_id=p_item and settlement_id is null;
  perform public.notify_user((select owner_user_id from public.sellers where id=it.seller_id),'Return requested for order #'||o.order_number,it.name||': '||trim(p_reason),'/seller/returns');
  return rid;
end $$;
create function public.update_return(p_id uuid,p_action text,p_note text default null) returns void language plpgsql security definer set search_path='' as $$
declare r public.return_requests%rowtype; it public.store_order_items%rowtype; o public.store_orders%rowtype; due timestamptz;
begin
  select * into r from public.return_requests where id=p_id for update;
  if r.id is null or not public.can_manage_item(r.item_id) then raise exception 'Return not found.' using errcode='42501'; end if;
  select * into it from public.store_order_items where id=r.item_id for update; select * into o from public.store_orders where id=it.order_id;
  if not ((r.status='requested' and p_action in('approved','rejected')) or (r.status='approved' and p_action='picked_up') or (r.status='picked_up' and p_action='received')) then raise exception 'A return that is % cannot become %.',replace(r.status,'_',' '),replace(p_action,'_',' '); end if;
  if p_action='rejected' and length(trim(coalesce(p_note,'')))<5 then raise exception 'Explain to the customer why the return is declined.'; end if;
  update public.return_requests set status=p_action,note=coalesce(nullif(trim(p_note),''),note),updated_at=now() where id=p_id;
  perform set_config('kc.note',coalesce(p_note,''),true);
  if p_action='approved' then update public.store_order_items set status='return_approved' where id=it.id;
  elsif p_action='rejected' then
    due:=greatest(now(),it.delivered_at+make_interval(days=>it.return_days));
    update public.store_order_items set status='delivered' where id=it.id; update public.seller_ledger set available_at=due where item_id=it.id and settlement_id is null;
  elsif p_action='picked_up' then update public.store_order_items set status='return_picked_up' where id=it.id;
  else
    update public.store_order_items set status='returned' where id=it.id;
    if r.kind='return' then
      if it.product_id is not null and coalesce(p_note,'') !~* 'damaged' then perform public.move_stock(it.product_id,it.variant_id,it.quantity,'Returned from order #'||o.order_number,'return',o.id); end if;
      insert into public.seller_ledger(seller_id,item_id,kind,amount_paise,available_at) select seller_id,item_id,kind||'_reversal',-amount_paise,now() from public.seller_ledger where item_id=it.id and kind in('sale','commission') on conflict do nothing;
      update public.seller_ledger set available_at=now() where item_id=it.id and available_at='infinity';
      update public.store_order_items set status='refund_processing' where id=it.id;
      perform public.item_refund(it.id,'Item returned');
    else
      -- Replacement or exchange: the returned unit does not go back on sale; a new one leaves stock.
      if public.move_stock(it.product_id,it.variant_id,-it.quantity,'Replacement for order #'||o.order_number,'replacement',o.id) is null then raise exception 'There is no stock left to send a replacement. Restock first, or ask the customer to switch to a refund.'; end if;
      update public.store_order_items set status='replaced' where id=it.id; update public.return_requests set status='completed' where id=p_id;
      update public.seller_ledger set available_at=now() where item_id=it.id and settlement_id is null;
    end if;
  end if;
  perform public.notify_user(o.user_id,'Return update for order #'||o.order_number,it.name||': '||replace(p_action,'_',' ')||coalesce('. '||nullif(trim(p_note),''),''),'/account/orders/'||o.id);
end $$;
-- Called by the server after the payment provider answers, or by finance for refunds paid by bank transfer.
create function public.settle_refund(p_id uuid,p_ok boolean,p_ref text,p_error text default null) returns void language plpgsql security definer set search_path='' as $$
declare r public.refunds%rowtype; o public.store_orders%rowtype; paid int; back int;
begin
  if auth.role() is distinct from 'service_role' then perform public.require_perm('finance'); end if;
  select * into r from public.refunds where id=p_id for update;
  if r.id is null or r.status='processed' then return; end if;
  update public.refunds set status=case when p_ok then 'processed' else 'failed' end,provider_ref=coalesce(p_ref,provider_ref),error=left(p_error,300),processed_at=case when p_ok then now() end where id=p_id;
  if not p_ok then return; end if;
  insert into public.payment_transactions(order_id,provider,kind,provider_ref,amount_paise,detail) values(r.order_id,case when p_ref like 'rfnd_%' then 'razorpay' else 'manual' end,'refund',p_ref,r.amount_paise,r.reason) on conflict do nothing;
  if r.item_id is not null then update public.store_order_items set status='refunded' where id=r.item_id and status='refund_processing'; update public.return_requests set status='completed',updated_at=now() where item_id=r.item_id and status='received'; end if;
  select coalesce(sum(amount_paise) filter(where kind in('captured','cod_collected')),0),coalesce(sum(amount_paise) filter(where kind='refund'),0) into paid,back from public.payment_transactions where order_id=r.order_id;
  update public.store_orders set payment_status=case when back>=paid then 'refunded' else 'partially_refunded' end where id=r.order_id returning * into o;
  perform public.notify_user(o.user_id,'Refund sent for order #'||o.order_number,'₹'||trim(to_char(r.amount_paise/100.0,'FM99999990.00'))||' is on its way to you.','/account/orders/'||o.id);
end $$;
create function public.claim_refund(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.refunds%rowtype;
begin
  update public.refunds set status='processing',error=null where id=p_id and status in('pending','failed') returning * into r;
  if r.id is null then return null; end if;
  return (select jsonb_build_object('id',r.id,'amount',r.amount_paise,'payment_id',o.razorpay_payment_id,'method',o.payment_method) from public.store_orders o where o.id=r.order_id);
end $$;
create function public.seller_balance(p_seller uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if p_seller is distinct from public.my_seller_id() and not public.has_perm('finance') then raise exception 'Not allowed.' using errcode='42501'; end if;
  return (select jsonb_build_object('available_paise',coalesce(sum(amount_paise) filter(where available_at<=now()),0),'upcoming_paise',coalesce(sum(amount_paise) filter(where available_at>now()),0),
    'sales_paise',coalesce(sum(amount_paise) filter(where kind in('sale','sale_reversal')),0),'fees_paise',coalesce(-sum(amount_paise) filter(where kind in('commission','commission_reversal','ad_spend')),0),'paid_paise',coalesce(-sum(amount_paise) filter(where kind='payout'),0)) from public.seller_ledger where seller_id=p_seller);
end $$;
create function public.record_payout(p_seller uuid,p_amount integer,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid; avail int;
begin
  perform public.require_perm('finance'); perform 1 from public.sellers where id=p_seller for update;
  select coalesce(sum(amount_paise),0) into avail from public.seller_ledger where seller_id=p_seller and available_at<=now();
  if p_amount<=0 or p_amount>avail then raise exception 'The available balance is ₹%.',trim(to_char(avail/100.0,'FM99999990.00')); end if;
  if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Enter the bank transfer reference.'; end if;
  insert into public.settlements(seller_id,amount_paise,reference,paid_by) values(p_seller,p_amount,trim(p_reference),auth.uid()) returning id into sid;
  insert into public.seller_ledger(seller_id,kind,amount_paise,settlement_id) values(p_seller,'payout',-p_amount,sid);
  perform public.audit('payout','sellers',p_seller::text,jsonb_build_object('amount_paise',p_amount,'reference',p_reference));
  perform public.notify_user((select owner_user_id from public.sellers where id=p_seller),'Payout sent','Reference '||trim(p_reference),'/seller/finance');
  return sid;
end $$;

-- Existing customer lookup: verified phone still works, and signed-in orders are now matched by account too.
create or replace function public.get_my_store_orders() returns table(id uuid,order_number bigint,customer_name text,phone text,items jsonb,subtotal_paise integer,discount_paise integer,loyalty_discount_paise integer,loyalty_points_redeemed integer,coupon_code text,status text,payment_status text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select o.id,o.order_number,o.customer_name,o.phone,o.items,o.subtotal_paise,coalesce(o.discount_paise,0),coalesce(o.loyalty_discount_paise,0),coalesce(o.loyalty_points_redeemed,0),o.coupon_code,o.status,o.payment_status,o.created_at
  from public.store_orders o where auth.uid() is not null and (o.user_id=auth.uid() or (length(public.phone10(auth.jwt()->>'phone'))=10 and public.phone10(o.phone)=public.phone10(auth.jwt()->>'phone')))
  order by o.created_at desc limit 100 $$;

---------------------------------------------------------------- access
do $$ declare t text; r record; begin
  -- Orders are written only by the functions above. This removes any earlier direct-insert policy.
  for r in select policyname from pg_policies where schemaname='public' and tablename='store_orders' loop execute format('drop policy %I on public.store_orders',r.policyname); end loop;
  foreach t in array array['order_status_transitions','store_order_items','order_events','payment_transactions','refunds','settlements','seller_ledger','serviceable_pincodes','shipments','shipment_items','return_requests'] loop execute format('alter table public.%I enable row level security',t); end loop;
end $$;
create function public.owns_order(p uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.store_orders o where o.id=p and auth.uid() is not null and (o.user_id=auth.uid() or (length(public.phone10(auth.jwt()->>'phone'))=10 and public.phone10(o.phone)=public.phone10(auth.jwt()->>'phone')))) $$;
create policy "customer or staff" on public.store_orders for select to authenticated using (user_id=(select auth.uid()) or (length(public.phone10((select auth.jwt()->>'phone')))=10 and public.phone10(phone)=public.phone10((select auth.jwt()->>'phone'))) or (select public.has_perm('orders')) or (select public.has_perm('finance')) or (select public.has_perm('logistics')));
create policy "read" on public.order_status_transitions for select using (true);
create policy "customer, seller or staff" on public.store_order_items for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('orders')) or (select public.has_perm('logistics')) or (select public.has_perm('finance')) or public.owns_order(order_id));
create policy "customer, seller or staff" on public.order_events for select to authenticated using ((select public.has_perm('orders')) or public.owns_order(order_id) or item_id in(select id from public.store_order_items where seller_id=(select public.my_seller_id())));
create policy "customer or finance" on public.payment_transactions for select to authenticated using ((select public.has_perm('finance')) or (select public.has_perm('orders')) or public.owns_order(order_id));
create policy "customer or finance" on public.refunds for select to authenticated using ((select public.has_perm('finance')) or (select public.has_perm('orders')) or public.owns_order(order_id));
create policy "seller or finance" on public.settlements for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('finance')));
create policy "seller or finance" on public.seller_ledger for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('finance')));
create policy "read" on public.serviceable_pincodes for select using (true);
create policy "staff write" on public.serviceable_pincodes for all to authenticated using ((select public.has_perm('logistics'))) with check ((select public.has_perm('logistics')));
create policy "customer, seller or staff" on public.shipments for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('orders')) or (select public.has_perm('logistics')) or public.owns_order(order_id));
create policy "through shipment" on public.shipment_items for select to authenticated using (shipment_id in(select id from public.shipments));
create policy "customer, seller or staff" on public.return_requests for select to authenticated using (user_id=(select auth.uid()) or seller_id=(select public.my_seller_id()) or (select public.has_perm('orders')));

-- A seller needs the delivery address, but not the customer's email, payment details or the other sellers' items.
create function public.seller_orders(p_status text[] default null,p_limit int default 100) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc),'[]') from (
    select jsonb_build_object('order_id',o.id,'order_number',o.order_number,'created_at',o.created_at,'payment_method',o.payment_method,'paid',o.payment_status in('paid','partially_refunded'),'name',o.customer_name,'phone',o.phone,'address',o.address,'note',o.customer_note,'gift_message',o.gift_message,'delivery_option',o.delivery_option,
      'items',jsonb_agg(to_jsonb(i)||jsonb_build_object('shipment',(select to_jsonb(s) from public.shipments s join public.shipment_items si on si.shipment_id=s.id where si.item_id=i.id)) order by i.name)) x
    from public.store_order_items i join public.store_orders o on o.id=i.order_id
    where i.seller_id=public.my_seller_id() and i.status<>'pending' and (p_status is null or i.status=any(p_status)) group by o.id order by o.created_at desc limit least(p_limit,200)) t $$;
