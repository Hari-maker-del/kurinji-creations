-- Recorded from the hosted project, where this ran as 202611210001 and 202611210002 but was never committed.
-- The guards let it run on a database that already has these objects.
alter table public.store_loyalty_redemptions
  add column if not exists phone text not null default '',
  add column if not exists expires_at timestamptz not null default now()+interval '30 minutes';
alter table public.store_loyalty_redemptions alter column phone drop default;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='store_loyalty_redemptions_account_id_fkey') then
    alter table public.store_loyalty_redemptions add constraint store_loyalty_redemptions_account_id_fkey foreign key(account_id) references public.store_loyalty_accounts(id) on delete restrict; end if;
  if not exists(select 1 from pg_constraint where conname='store_loyalty_redemptions_discount_paise_check') then
    alter table public.store_loyalty_redemptions add constraint store_loyalty_redemptions_discount_paise_check check (discount_paise>0); end if;
  if not exists(select 1 from pg_policies where tablename='store_loyalty_redemptions') then
    create policy "Admins can view loyalty redemptions" on public.store_loyalty_redemptions for select to authenticated using (exists(select 1 from public.store_admins a where a.user_id=auth.uid())); end if;
end $$;
create index if not exists store_loyalty_redemptions_expiry_idx on public.store_loyalty_redemptions(expires_at) where status='reserved';
alter table public.store_loyalty_ledger drop constraint if exists store_loyalty_ledger_event_type_check;
alter table public.store_loyalty_ledger add constraint store_loyalty_ledger_event_type_check check (event_type in ('order_reward','admin_adjustment','redemption_reserve','redemption_release'));

CREATE OR REPLACE FUNCTION public.reserve_store_loyalty_points(p_order_id uuid, p_phone text, p_requested_points integer)
 RETURNS TABLE(points_redeemed integer, discount_paise integer, remaining_points integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o public.store_orders%rowtype; a public.store_loyalty_accounts%rowtype;
 normalized_phone text; base_amount integer; max_points integer; use_points integer; discount integer;
begin
 if p_requested_points is null or p_requested_points<0 or p_requested_points>1000000 then
  raise exception 'Invalid points amount';
 end if;
 select * into o from public.store_orders where id=p_order_id for update;
 if not found or o.payment_status<>'pending' then raise exception 'Order is not available for points redemption'; end if;
 if p_requested_points=0 then
  return query select 0,0,0; return;
 end if;
 normalized_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
 if length(normalized_phone)<8 or normalized_phone<>regexp_replace(coalesce(o.phone,''),'[^0-9]','','g') then
  raise exception 'Phone number does not match this order';
 end if;
 select * into a from public.store_loyalty_accounts where phone=normalized_phone for update;
 if not found then raise exception 'No loyalty points found for this phone number'; end if;
 if exists(select 1 from public.store_loyalty_redemptions where order_id=p_order_id) then
  raise exception 'Points have already been reserved for this order';
 end if;
 base_amount:=greatest(0,o.subtotal_paise-coalesce(o.discount_paise,0));
 max_points:=floor((base_amount::numeric*0.20)/10)::integer;
 use_points:=least(p_requested_points,a.points_balance,max_points);
 if use_points<1 then raise exception 'No redeemable points available for this order'; end if;
 discount:=use_points*10;
 if base_amount-discount<100 then
  use_points:=least(use_points,greatest(0,floor((base_amount-100)::numeric/10)::integer));
  discount:=use_points*10;
 end if;
 if use_points<1 then raise exception 'Order total must remain at least ₹1'; end if;
 update public.store_loyalty_accounts set points_balance=points_balance-use_points,updated_at=now() where id=a.id returning * into a;
 insert into public.store_loyalty_redemptions(order_id,account_id,phone,points,discount_paise)
 values(p_order_id,a.id,normalized_phone,use_points,discount);
 update public.store_orders set loyalty_points_redeemed=use_points,loyalty_discount_paise=discount,loyalty_redemption_status='reserved'
 where id=p_order_id;
 insert into public.store_loyalty_ledger(account_id,order_id,points,event_type,description)
 values(a.id,p_order_id,-use_points,'redemption_reserve','Points reserved for order #'||o.order_number);
 return query select use_points,discount,a.points_balance;
end; $function$;
CREATE OR REPLACE FUNCTION public.release_store_loyalty_redemption(p_order_id uuid, p_razorpay_order_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o public.store_orders%rowtype; r public.store_loyalty_redemptions%rowtype;
begin
 select * into o from public.store_orders where id=p_order_id for update;
 if not found or (p_razorpay_order_id is not null and o.razorpay_order_id is distinct from p_razorpay_order_id)
    or o.payment_status<>'pending' then return false; end if;
 select * into r from public.store_loyalty_redemptions where order_id=p_order_id for update;
 if not found or r.status<>'reserved' then return true; end if;
 update public.store_loyalty_accounts set points_balance=points_balance+r.points,updated_at=now() where id=r.account_id;
 update public.store_loyalty_redemptions set status='released',updated_at=now() where id=r.id;
 update public.store_orders set loyalty_redemption_status='released' where id=p_order_id;
 insert into public.store_loyalty_ledger(account_id,order_id,points,event_type,description)
 values(r.account_id,p_order_id,r.points,'redemption_release','Unused points returned for order #'||o.order_number);
 return true;
end; $function$;
revoke all on function public.reserve_store_loyalty_points(uuid,text,integer), public.release_store_loyalty_redemption(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_store_loyalty_points(uuid,text,integer), public.release_store_loyalty_redemption(uuid,text) to service_role;
