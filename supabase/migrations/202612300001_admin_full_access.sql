-- Admin can edit the store's own words and contact details, correct orders, sellers and customer names, and see who changed what.

---------------------------------------------------------------- activity record: keep the old value beside the new one
alter table public.audit_logs add column if not exists before jsonb;
create index if not exists audit_logs_entity_idx on public.audit_logs(entity,id desc);
create or replace function public.audit_row() returns trigger language plpgsql security definer set search_path='' as $$
declare n jsonb:=case when tg_op='DELETE' then '{}' else to_jsonb(new) end; o jsonb:=case when tg_op='INSERT' then '{}' else to_jsonb(old) end; r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end; keys text[];
  -- Written by the system as people shop, or recorded elsewhere (stock has its own log, approvals their own entry).
  skip text[]:=array['updated_at','search','rating_avg','rating_count','view_count','sold_count','stock_quantity','usage_count','approval_status','review_note'];
begin
  if auth.uid() is null then return null; end if;
  if tg_table_name='products' and not public.has_perm('catalogue') then return null; end if;
  if tg_op='UPDATE' then
    select array_agg(k) into keys from jsonb_object_keys(n) k where n->k is distinct from o->k and k<>all(skip);
    if keys is null then return null; end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity,entity_id,detail,before) values(auth.uid(),lower(tg_op),tg_table_name,coalesce(r->>'id',r->>'key',r->>'slug',r->>'user_id',r->>'prefix'),
    case when tg_op='UPDATE' then (select jsonb_object_agg(k,n->k) from unnest(keys) k)||case when r ? 'name' and not 'name'=any(keys) then jsonb_build_object('_name',r->'name') else '{}' end
         when tg_op='INSERT' then jsonb_strip_nulls(jsonb_build_object('_name',coalesce(r->'name',r->'title',r->'question',r->'code'))) end,
    case when tg_op='UPDATE' then (select jsonb_object_agg(k,o->k) from unnest(keys) k) when tg_op='DELETE' then o-skip end);
  return null;
end $$;
create trigger products_audit after insert or update or delete on public.products for each row execute function public.audit_row();
create trigger serviceable_pincodes_audit after insert or update or delete on public.serviceable_pincodes for each row execute function public.audit_row();

---------------------------------------------------------------- the store's own words
create table public.site_pages (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=60),
  title text not null check (length(trim(title)) between 2 and 90), summary text not null default '' check (length(summary)<=300),
  body text not null default '' check (length(body)<=30000), is_published boolean not null default true, updated_at timestamptz not null default now()
);
create table public.site_faqs (
  id uuid primary key default gen_random_uuid(), topic text not null check (length(trim(topic)) between 2 and 60),
  question text not null check (length(trim(question)) between 5 and 200), answer text not null check (length(trim(answer)) between 2 and 2000),
  sort_order integer not null default 100, is_active boolean not null default true
);
alter table public.site_pages enable row level security;
alter table public.site_faqs enable row level security;
create policy "read" on public.site_pages for select using (is_published or (select public.has_perm('marketing')));
create policy "staff write" on public.site_pages for all to authenticated using ((select public.has_perm('marketing'))) with check ((select public.has_perm('marketing')));
create policy "read" on public.site_faqs for select using (is_active or (select public.has_perm('marketing')));
create policy "staff write" on public.site_faqs for all to authenticated using ((select public.has_perm('marketing'))) with check ((select public.has_perm('marketing')));
create trigger site_pages_audit after insert or update or delete on public.site_pages for each row execute function public.audit_row();
create trigger site_faqs_audit after insert or update or delete on public.site_faqs for each row execute function public.audit_row();
create trigger site_pages_set_updated_at before update on public.site_pages for each row execute function public.set_updated_at();
revoke all on public.site_pages,public.site_faqs from anon,authenticated;
grant select on public.site_pages,public.site_faqs to anon,authenticated;
grant insert,update,delete on public.site_pages,public.site_faqs to authenticated;
grant all on public.site_pages,public.site_faqs to service_role;

insert into public.site_faqs(topic,question,answer,sort_order) values
 ('Orders','Do I need an account to order?','No. You can check out as a guest with your mobile number and email. If you later create an account and verify the same mobile number, those orders move into it.',10),
 ('Orders','Can I cancel an order?','Yes, until the seller packs it. Open the order and choose Cancel item. If you paid online, the refund goes back to the same card, UPI or account.',20),
 ('Orders','Can I ask for a different colour or design?','On products marked for customising, choose Request a custom version on the product page. Your request goes to the seller with the order.',30),
 ('Delivery','How much is delivery?',E'Standard delivery is {standard delivery}.\nDelivery is free on orders over {free delivery from}.\nExpress delivery, where it is available, is {express delivery}.',40),
 ('Delivery','When will my order arrive?','Enter your PIN code on any product page to see the expected dates. Items from different sellers can arrive in separate parcels.',50),
 ('Delivery','How do I track my order?','Open it from your account, or use Track an order with your order number and mobile number. Once it ships you will see the courier and tracking number.',60),
 ('Payment','How can I pay?',E'Pay online by UPI, card, net banking or wallet on Razorpay''s page.\nPay on delivery is offered on many products and PIN codes, up to {pay on delivery limit}.',70),
 ('Payment','Do you store my card details?','No. Card details are entered on Razorpay''s page and never reach our servers.',80),
 ('Payment','Money left my account but the order says unpaid. What now?','Wait a few minutes: the order updates by itself when the bank confirms. If the order had already expired, the money is refunded in full.',90),
 ('Returns and refunds','Can I return something?','Each product page shows its return window. Within that time, open the order and choose Return or exchange. Some items, such as earrings that have been worn and custom pieces, cannot be returned unless they are faulty.',100),
 ('Returns and refunds','When do I get my refund?','We start the refund once the seller has received and checked the item. Banks then usually take 5 to 7 working days.',110);

insert into public.store_settings(key,value) values('contact','{}'),('welcome','{}') on conflict do nothing;
drop policy "marketing writes announcement" on public.store_settings;
create policy "marketing writes store words" on public.store_settings for update to authenticated
  using (key in('announcement','contact','welcome') and (select public.has_perm('marketing'))) with check (key in('announcement','contact','welcome') and (select public.has_perm('marketing')));
-- Someone who leaves the email list on request is taken off it.
create policy "staff remove" on public.newsletter_subscribers for delete to authenticated using ((select public.has_perm('marketing')));

---------------------------------------------------------------- orders
create table public.order_notes (id bigint generated always as identity primary key,order_id uuid not null references public.store_orders(id) on delete cascade,author_id uuid references auth.users(id) on delete set null default auth.uid(),author_name text,
  body text not null check (length(trim(body)) between 1 and 1000),created_at timestamptz not null default now());
create index order_notes_order_idx on public.order_notes(order_id,id);
alter table public.order_notes enable row level security;
create policy "staff read" on public.order_notes for select to authenticated using ((select public.has_perm('orders')) or (select public.has_perm('logistics')));
revoke all on public.order_notes from anon,authenticated; grant select on public.order_notes to authenticated; grant all on public.order_notes to service_role;
create function public.add_order_note(p_order uuid,p_body text) returns void language plpgsql security definer set search_path='' as $$
begin
  if not (public.has_perm('orders') or public.has_perm('logistics')) then raise exception 'You do not have permission to do this.' using errcode='42501'; end if;
  if length(trim(coalesce(p_body,'')))=0 then raise exception 'Write the note first.'; end if;
  insert into public.order_notes(order_id,author_name,body) select p_order,coalesce(nullif(u.raw_user_meta_data->>'full_name',''),u.email,u.phone),left(trim(p_body),1000) from auth.users u where u.id=auth.uid();
end $$;
-- Corrects who and where an order goes to. Prices, items and payment are never editable; they change only through cancelling, returns and refunds.
create function public.update_order_details(p_order uuid,p jsonb) returns void language plpgsql security definer set search_path='' as $$
declare o public.store_orders%rowtype; a jsonb; ph text:=public.phone10(p->>'phone'); pin text:=trim(coalesce(p->>'pincode','')); mail text:=nullif(lower(trim(coalesce(p->>'email',''))),''); txt text;
begin
  perform public.require_perm('orders');
  select * into o from public.store_orders where id=p_order for update;
  if o.id is null then raise exception 'Order not found.'; end if;
  if not exists(select 1 from public.store_order_items where order_id=o.id and status in('pending','confirmed','processing','packed','ready_for_dispatch')) then raise exception 'Everything in this order has been sent or cancelled, so its address can no longer change.'; end if;
  if length(trim(coalesce(p->>'name','')))<2 or ph !~ '^[6-9][0-9]{9}$' or length(trim(coalesce(p->>'line1','')))<5 or length(trim(coalesce(p->>'city','')))<2 or length(trim(coalesce(p->>'state','')))<2 then raise exception 'Check the delivery name, mobile number and address.'; end if;
  if mail is not null and mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Check the email address.'; end if;
  if pin !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid 6-digit PIN code.'; end if;
  if not coalesce((public.check_pincode(pin)->>'serviceable')::boolean,false) then raise exception 'We do not deliver to this PIN code.'; end if;
  if o.payment_method='cod' and not coalesce((public.check_pincode(pin)->>'cod')::boolean,false) then raise exception 'Pay on delivery is not offered at this PIN code.'; end if;
  a:=jsonb_strip_nulls(jsonb_build_object('name',trim(p->>'name'),'phone',ph,'line1',trim(p->>'line1'),'line2',nullif(trim(coalesce(p->>'line2','')),''),'city',trim(p->>'city'),'state',trim(p->>'state'),'pincode',pin));
  txt:=concat_ws(E'\n',a->>'line1',a->>'line2',(a->>'city')||', '||(a->>'state')||' '||pin);
  update public.store_orders set customer_name=a->>'name',phone=ph,email=mail,address=txt,shipping_address=coalesce(shipping_address,'{}')-'line2'||a where id=o.id;
  insert into public.audit_logs(actor_id,action,entity,entity_id,detail,before) values(auth.uid(),'update','store_orders',o.id::text,
    jsonb_build_object('_name','#'||o.order_number,'name',a->>'name','phone',ph,'email',mail,'address',txt),jsonb_build_object('name',o.customer_name,'phone',o.phone,'email',o.email,'address',o.address));
end $$;

---------------------------------------------------------------- sellers
create function public.admin_update_seller(p_id uuid,p jsonb) returns void language plpgsql security definer set search_path='' as $$
declare s public.sellers%rowtype; d public.seller_private%rowtype; was jsonb; now_ jsonb; keys text[]; bank text[]:=array['pan','gstin','bank_holder','bank_account','bank_ifsc'];
begin
  perform public.require_perm('sellers');
  select * into s from public.sellers where id=p_id for update; if s.id is null then raise exception 'Seller not found.'; end if;
  -- Changing where money goes needs full access, not only the seller role.
  if p ?| bank and not public.has_perm('*') then raise exception 'Only someone with full access can change tax and bank details.' using errcode='42501'; end if;
  if p ? 'business_name' and length(trim(coalesce(p->>'business_name','')))<2 then raise exception 'Enter the shop name.'; end if;
  select * into d from public.seller_private where seller_id=p_id;
  was:=jsonb_build_object('business_name',s.business_name,'about',s.about)||coalesce(to_jsonb(d),'{}');
  update public.sellers set business_name=coalesce(nullif(trim(p->>'business_name'),''),business_name),about=case when p ? 'about' then nullif(trim(p->>'about'),'') else about end where id=p_id returning * into s;
  if d.seller_id is not null then
    update public.seller_private set contact_name=coalesce(nullif(trim(p->>'contact_name'),''),contact_name),phone=coalesce(nullif(trim(p->>'phone'),''),phone),email=coalesce(nullif(trim(p->>'email'),''),email),
      address=coalesce(nullif(trim(p->>'address'),''),address),pincode=coalesce(nullif(trim(p->>'pincode'),''),pincode),pan=coalesce(nullif(upper(trim(p->>'pan')),''),pan),gstin=case when p ? 'gstin' then nullif(upper(trim(p->>'gstin')),'') else gstin end,
      bank_holder=coalesce(nullif(trim(p->>'bank_holder'),''),bank_holder),bank_account=coalesce(nullif(trim(p->>'bank_account'),''),bank_account),bank_ifsc=coalesce(nullif(upper(trim(p->>'bank_ifsc')),''),bank_ifsc),updated_at=now() where seller_id=p_id returning * into d;
  end if;
  now_:=jsonb_build_object('business_name',s.business_name,'about',s.about)||coalesce(to_jsonb(d),'{}');
  select array_agg(k) into keys from jsonb_object_keys(now_) k where now_->k is distinct from was->k and k<>'updated_at';
  if keys is null then return; end if;
  -- The record says that identity and bank details changed, never what they are.
  insert into public.audit_logs(actor_id,action,entity,entity_id,detail,before) select auth.uid(),'update','sellers',p_id::text,
    jsonb_build_object('_name',s.business_name)||jsonb_object_agg(k,case when k=any(bank) then to_jsonb('changed'::text) else now_->k end),jsonb_object_agg(k,case when k=any(bank) then to_jsonb('hidden'::text) else was->k end) from unnest(keys) k;
  if s.owner_user_id is not null then perform public.notify_user(s.owner_user_id,'Our team updated your shop details',case when keys && bank then 'Your tax or bank details were changed. If you did not ask for this, contact us now.' else 'Check them in Shop settings.' end,'/seller/settings'); end if;
end $$;

---------------------------------------------------------------- customers
create function public.customer_detail(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u auth.users%rowtype; l public.store_loyalty_accounts%rowtype;
begin
  perform public.require_perm('customers');
  select * into u from auth.users where id=p_id; if u.id is null then return null; end if;
  if length(public.phone10(u.phone))=10 then select * into l from public.store_loyalty_accounts x where public.phone10(x.phone)=public.phone10(u.phone) order by x.created_at limit 1; end if;
  return jsonb_build_object('id',u.id,'email',u.email,'phone',u.phone,'name',u.raw_user_meta_data->>'full_name','created_at',u.created_at,'last_sign_in_at',u.last_sign_in_at,'banned_until',u.banned_until,
    'staff_role',case when exists(select 1 from public.store_admins where user_id=u.id) then 'owner' else (select role from public.staff_members where user_id=u.id) end,
    'orders_count',(select count(*) from public.store_orders where user_id=u.id),'spent',(select coalesce(sum(total_paise),0) from public.store_orders where user_id=u.id and payment_status in('paid','partially_refunded')),
    'orders',(select coalesce(jsonb_agg(x),'[]') from (select o.id,o.order_number,o.created_at,o.total_paise,o.subtotal_paise,o.status,o.payment_status from public.store_orders o where o.user_id=u.id order by o.created_at desc limit 20) x),
    'addresses',(select coalesce(jsonb_agg(x),'[]') from (select a.id,a.label,a.name,a.phone,a.line1,a.line2,a.city,a.state,a.pincode,a.is_default from public.addresses a where a.user_id=u.id order by a.is_default desc,a.created_at) x),
    'tickets',(select coalesce(jsonb_agg(x),'[]') from (select t.id,t.ticket_number,t.subject,t.status,t.updated_at from public.support_tickets t where t.user_id=u.id order by t.updated_at desc limit 10) x),
    'reviews',(select coalesce(jsonb_agg(x),'[]') from (select r.id,r.rating,r.title,r.body,r.status,r.created_at,p.name product from public.product_reviews r join public.products p on p.id=r.product_id where r.user_id=u.id order by r.created_at desc limit 10) x),
    'wishlist',(select count(*) from public.wishlist_items i join public.wishlists w on w.id=i.wishlist_id where w.user_id=u.id),
    'seller',(select jsonb_build_object('id',s.id,'name',s.business_name) from public.sellers s where s.owner_user_id=u.id),
    'points',case when l.id is null then null else jsonb_build_object('id',l.id,'balance',l.points_balance,'tier',l.tier) end);
end $$;
create function public.rename_customer(p_id uuid,p_name text) returns void language plpgsql security definer set search_path='' as $$
declare was text;
begin
  perform public.require_perm('customers');
  if length(trim(coalesce(p_name,''))) not between 2 and 80 then raise exception 'Enter a name of 2 to 80 letters.'; end if;
  if not public.has_perm('*') and (exists(select 1 from public.store_admins where user_id=p_id) or exists(select 1 from public.staff_members where user_id=p_id)) then raise exception 'Only someone with full access can change a staff account.' using errcode='42501'; end if;
  select raw_user_meta_data->>'full_name' into was from auth.users where id=p_id; if not found then raise exception 'Customer not found.'; end if;
  update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}')||jsonb_build_object('full_name',trim(p_name)) where id=p_id;
  insert into public.audit_logs(actor_id,action,entity,entity_id,detail,before) values(auth.uid(),'update','customers',p_id::text,jsonb_build_object('name',trim(p_name)),jsonb_build_object('name',was));
end $$;
-- Same rules as before, now for anyone with full access, and recorded.
create or replace function public.adjust_store_loyalty_points(p_account_id uuid,p_points integer,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.store_loyalty_accounts%rowtype;
begin
  if not public.has_perm('*') then raise exception 'You do not have permission to do this.' using errcode='42501'; end if;
  if p_points is null or p_points=0 or abs(p_points)>100000 or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Enter a number of points and a reason.'; end if;
  select * into a from public.store_loyalty_accounts where id=p_account_id for update;
  if not found then raise exception 'Points account not found.'; end if;
  if a.points_balance+p_points<0 then raise exception 'This customer has only % points.',a.points_balance; end if;
  update public.store_loyalty_accounts set points_balance=points_balance+p_points,lifetime_points=lifetime_points+greatest(p_points,0),tier=public.loyalty_tier(lifetime_points+greatest(p_points,0)),updated_at=now() where id=p_account_id;
  insert into public.store_loyalty_ledger(account_id,points,event_type,description) values(p_account_id,p_points,'admin_adjustment',trim(p_reason));
  perform public.audit('points','customers',p_account_id::text,jsonb_build_object('_name',a.customer_name,'points',p_points,'reason',trim(p_reason)));
  return true;
end $$;

---------------------------------------------------------------- what is happening across the store, limited to what the person may see
create function public.admin_feed(p_limit int default 12) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare n int:=least(greatest(coalesce(p_limit,12),1),50);
begin
  if coalesce(array_length(public.my_permissions(),1),0)=0 then raise exception 'Staff only.' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(f order by f.at desc),'[]') from (select * from (
    (select 'order' kind,'Order #'||order_number title,customer_name detail,created_at at,'/admin/orders/'||id href from public.store_orders where public.has_perm('orders') or public.has_perm('logistics') order by created_at desc limit n)
    union all (select 'return','Return asked for',i.name,r.created_at,'/admin/returns' from public.return_requests r join public.store_order_items i on i.id=r.item_id where public.has_perm('orders') order by r.created_at desc limit n)
    union all (select 'customer','New account',coalesce(nullif(raw_user_meta_data->>'full_name',''),email,phone),created_at,'/admin/customers/'||id from auth.users where public.has_perm('customers') order by created_at desc limit n)
    union all (select 'seller','Seller applied',business_name,created_at,'/admin/sellers/'||id from public.sellers where public.has_perm('sellers') and not is_house order by created_at desc limit n)
    union all (select 'ticket','Support request',subject,created_at,'/admin/support/'||id from public.support_tickets where public.has_perm('support') order by created_at desc limit n)
    union all (select 'review',r.rating||'-star review',p.name,r.created_at,'/admin/reviews?show=all' from public.product_reviews r join public.products p on p.id=r.product_id where public.has_perm('support') order by r.created_at desc limit n)
    union all (select 'question','Product question',q.question,q.created_at,'/admin/reviews?show=questions' from public.product_questions q where public.has_perm('support') order by q.created_at desc limit n)
  ) every order by at desc limit n) f);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.add_order_note(uuid,text)','public.update_order_details(uuid,jsonb)','public.admin_update_seller(uuid,jsonb)','public.customer_detail(uuid)','public.rename_customer(uuid,text)','public.adjust_store_loyalty_points(uuid,integer,text)','public.admin_feed(int)'] loop
    execute format('revoke all on function %s from public,anon,authenticated',f); execute format('grant execute on function %s to authenticated,service_role',f); end loop;
end $$;
