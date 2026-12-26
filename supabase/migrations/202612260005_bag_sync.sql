-- Replaces a signed-in shopper's saved bag in one step, so two devices never leave half a bag behind.
create function public.save_bag(p_items jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to save your bag.' using errcode='42501'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>100 then raise exception 'Your bag could not be saved.'; end if;
  delete from public.cart_items where user_id=auth.uid();
  insert into public.cart_items(user_id,product_id,variant_id,quantity,saved_for_later)
  select auth.uid(),p.id,v.id,greatest(1,least(max((e->>'quantity')::int),10)),bool_and(coalesce((e->>'saved')::boolean,false))
  from jsonb_array_elements(p_items) e join public.products p on p.id=(e->>'product_id')::uuid
  left join public.product_variants v on v.id=nullif(e->>'variant_id','')::uuid and v.product_id=p.id
  group by p.id,v.id;
end $$;
revoke all on function public.save_bag(jsonb) from public,anon,authenticated;
grant execute on function public.save_bag(jsonb) to authenticated,service_role;

-- Coupons the store chooses to advertise in the bag. Codes without is_public stay private (influencers, apologies).
alter table public.promo_codes add column if not exists is_public boolean not null default false;
create function public.public_offers() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code',code,'description',description,'discount_type',discount_type,'discount_value',discount_value,'min_order_paise',min_order_paise,'max_discount_paise',max_discount_paise) order by min_order_paise),'[]')
  from (select * from public.promo_codes where is_public and is_active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) and (usage_limit is null or usage_count<usage_limit) limit 5) c $$;
revoke all on function public.public_offers() from public;
grant execute on function public.public_offers() to anon,authenticated,service_role;

-- Guest orders join an account once its owner verifies the same mobile number.
create function public.claim_my_orders() returns integer language plpgsql security definer set search_path='' as $$
declare n int; ph text:=public.phone10(auth.jwt()->>'phone');
begin
  if auth.uid() is null or length(coalesce(ph,''))<>10 then return 0; end if;
  update public.store_orders set user_id=auth.uid() where user_id is null and public.phone10(phone)=ph;
  get diagnostics n=row_count; return n;
end $$;
revoke all on function public.claim_my_orders() from public,anon;
grant execute on function public.claim_my_orders() to authenticated,service_role;

-- A seller's commission rate and review notes are between them and the store, so the public can read only the shop's public columns.
revoke select on public.sellers from anon,authenticated;
grant select(id,owner_user_id,is_house,business_name,slug,about,status,rating_avg,rating_count,created_at,approved_at) on public.sellers to anon,authenticated;
create function public.my_seller() returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(s) from public.sellers s where owner_user_id=auth.uid() $$;
create function public.list_sellers(p_status text default null,p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not (public.has_perm('sellers') or public.has_perm('finance')) then raise exception 'You do not have permission to see sellers.' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(x order by x.created_at desc),'[]') from (select s.*,u.email owner_email,(select count(*) from public.products p where p.seller_id=s.id) products,
    (select coalesce(sum(l.amount_paise) filter(where l.available_at<=now()),0) from public.seller_ledger l where l.seller_id=s.id) available_paise,
    (select coalesce(sum(l.amount_paise) filter(where l.available_at>now() and l.available_at<>'infinity'),0) from public.seller_ledger l where l.seller_id=s.id) upcoming_paise
    from public.sellers s left join auth.users u on u.id=s.owner_user_id where (p_status is null or s.status=p_status) and (p_id is null or s.id=p_id)) x);
end $$;
revoke all on function public.my_seller(),public.list_sellers(text,uuid) from public,anon;
grant execute on function public.my_seller(),public.list_sellers(text,uuid) to authenticated,service_role;
create function public.update_shop_about(p_about text) returns void language plpgsql security definer set search_path='' as $$
begin update public.sellers set about=nullif(left(trim(p_about),1000),'') where owner_user_id=auth.uid(); if not found then raise exception 'Seller account not found.'; end if; end $$;
revoke all on function public.update_shop_about(text) from public,anon;
grant execute on function public.update_shop_about(text) to authenticated,service_role;
-- Marketing writes the announcement bar; every other setting stays with finance.
create policy "marketing writes announcement" on public.store_settings for update to authenticated using (key='announcement' and (select public.has_perm('marketing'))) with check (key='announcement' and (select public.has_perm('marketing')));
-- What people search for, counted.
create function public.search_report(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not (public.has_perm('analytics') or public.has_perm('marketing')) then raise exception 'You do not have permission to see searches.' using errcode='42501'; end if;
  return jsonb_build_object(
    'top',(select coalesce(jsonb_agg(x),'[]') from (select lower(trim(term)) term,count(*) searches,max(results) results from public.search_log where created_at>now()-make_interval(days=>p_days) group by 1 order by 2 desc limit 20) x),
    'none',(select coalesce(jsonb_agg(x),'[]') from (select lower(trim(term)) term,count(*) searches from public.search_log where created_at>now()-make_interval(days=>p_days) group by 1 having max(results)=0 order by 2 desc limit 20) x));
end $$;
revoke all on function public.search_report(int) from public,anon;
grant execute on function public.search_report(int) to authenticated,service_role;
-- The exact cash a courier collects for one seller's parcel. Delivery and other charges go on one parcel only, so an order from two sellers never charges them twice.
create function public.cash_to_collect(p_order uuid,p_seller uuid) returns int language plpgsql stable security definer set search_path='' as $$
declare o public.store_orders%rowtype; net int; first_seller uuid;
begin
  if not (p_seller=public.my_seller_id() or public.has_perm('orders') or public.has_perm('logistics')) then raise exception 'You cannot see this order.' using errcode='42501'; end if;
  select * into o from public.store_orders where id=p_order; if o.payment_method is distinct from 'cod' or o.payment_status<>'cod_due' then return 0; end if;
  select coalesce(sum(net_paise) filter(where seller_id=p_seller),0),min(seller_id::text)::uuid into net,first_seller from public.store_order_items where order_id=p_order and status<>'cancelled';
  return net+case when net>0 and first_seller=p_seller then coalesce(o.shipping_paise,0)+coalesce(o.cod_fee_paise,0)+coalesce(o.gift_wrap_paise,0) else 0 end;
end $$;
revoke all on function public.cash_to_collect(uuid,uuid) from public,anon;
grant execute on function public.cash_to_collect(uuid,uuid) to authenticated,service_role;
create or replace function public.seller_orders(p_status text[] default null,p_limit int default 100) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc),'[]') from (
    select jsonb_build_object('order_id',o.id,'order_number',o.order_number,'created_at',o.created_at,'payment_method',o.payment_method,'paid',o.payment_status in('paid','partially_refunded'),'name',o.customer_name,'phone',o.phone,'address',o.address,'note',o.customer_note,'gift_message',o.gift_message,'delivery_option',o.delivery_option,'collect_paise',public.cash_to_collect(o.id,public.my_seller_id()),
      'items',jsonb_agg(to_jsonb(i)||jsonb_build_object('shipment',(select to_jsonb(s) from public.shipments s join public.shipment_items si on si.shipment_id=s.id where si.item_id=i.id)) order by i.name)) x
    from public.store_order_items i join public.store_orders o on o.id=i.order_id
    where i.seller_id=public.my_seller_id() and i.status<>'pending' and (p_status is null or i.status=any(p_status)) group by o.id order by o.created_at desc limit least(p_limit,200)) t $$;
