-- Marketplace core: roles, sellers, category tree, brands, variants and catalogue rules.
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create extension if not exists pg_trgm with schema extensions;

---------------------------------------------------------------- roles
create table public.role_permissions (role text not null, permission text not null, primary key(role,permission));
insert into public.role_permissions(role,permission) values
 ('super_admin','*'),
 ('admin','catalogue'),('admin','orders'),('admin','sellers'),('admin','support'),('admin','finance'),('admin','marketing'),('admin','logistics'),('admin','customers'),('admin','analytics'),
 ('product_manager','catalogue'),('product_manager','marketing'),
 ('order_manager','orders'),('order_manager','logistics'),
 ('support','support'),('support','orders'),('support','customers'),
 ('finance','finance'),('finance','analytics'),
 ('warehouse','logistics');
create table public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','admin','product_manager','order_manager','support','finance','warehouse')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create function public.has_perm(p text) returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and (
    exists(select 1 from public.store_admins a where a.user_id=auth.uid())
    or exists(select 1 from public.staff_members s join public.role_permissions r on r.role=s.role
              where s.user_id=auth.uid() and (r.permission='*' or r.permission=p)))
$$;
create function public.my_permissions() returns text[] language sql stable security definer set search_path='' as $$
  select case when exists(select 1 from public.store_admins where user_id=auth.uid()) then array['*']
  else coalesce((select array_agg(r.permission) from public.staff_members s join public.role_permissions r on r.role=s.role where s.user_id=auth.uid()),'{}') end
$$;
create function public.require_perm(p text) returns void language plpgsql stable set search_path='' as $$
begin if not public.has_perm(p) then raise exception 'You do not have permission to do this.' using errcode='42501'; end if; end $$;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid, action text not null, entity text not null, entity_id text, detail jsonb, created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create function public.audit(p_action text,p_entity text,p_id text,p_detail jsonb default null) returns void
language sql security definer set search_path='' as $$ insert into public.audit_logs(actor_id,action,entity,entity_id,detail) values(auth.uid(),p_action,p_entity,p_id,p_detail) $$;
-- Records direct staff edits to configuration and catalogue tables.
create function public.audit_row() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if auth.uid() is not null then
    insert into public.audit_logs(actor_id,action,entity,entity_id,detail)
    values(auth.uid(),lower(tg_op),tg_table_name,coalesce(r->>'id',r->>'key',r->>'user_id',r->>'prefix'),
      case when tg_op='UPDATE' then (select jsonb_object_agg(n.key,n.value) from jsonb_each(to_jsonb(new)) n where n.value is distinct from to_jsonb(old)->n.key and n.key not in('updated_at','search')) end);
  end if;
  return null;
end $$;

create table public.store_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
-- Neutral defaults: no fees and no cash on delivery until the owner sets them in Admin > Settings.
insert into public.store_settings(key,value) values
 ('shipping','{"standard_paise":0,"free_above_paise":null,"express_paise":null,"gift_wrap_paise":0}'),
 ('cod','{"enabled":false,"fee_paise":0,"max_order_paise":500000}'),
 ('checkout','{"hold_minutes":30}');

---------------------------------------------------------------- sellers
create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid unique references auth.users(id) on delete set null,
  is_house boolean not null default false,
  business_name text not null check (length(business_name) between 2 and 120),
  slug text not null unique,
  about text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  review_note text,
  commission_bps integer not null default 1000 check (commission_bps between 0 and 5000),
  rating_avg numeric(3,2), rating_count integer not null default 0,
  created_at timestamptz not null default now(), approved_at timestamptz
);
create unique index sellers_one_house on public.sellers(is_house) where is_house;
insert into public.sellers(is_house,business_name,slug,status,commission_bps,approved_at,about)
values(true,'Kurinji Creations','kurinji-creations','approved',0,now(),'Pieces made and selected by the Kurinji Creations studio.');
-- Identity, tax and bank details live apart from the public seller profile.
create table public.seller_private (
  seller_id uuid primary key references public.sellers(id) on delete cascade,
  contact_name text not null, phone text not null, email text not null,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  pan text not null check (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  bank_holder text not null, bank_account text not null check (bank_account ~ '^[0-9]{9,18}$'), bank_ifsc text not null check (bank_ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  address text not null, pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  agreement_accepted_at timestamptz not null, updated_at timestamptz not null default now()
);
create table public.seller_documents (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id) on delete cascade,
  kind text not null check (kind in ('pan','gst','address','cheque','other')), path text not null, created_at timestamptz not null default now()
);
create table public.warehouses (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.sellers(id) on delete cascade,
  name text not null, address text not null, pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'), phone text, is_active boolean not null default true, created_at timestamptz not null default now()
);
create function public.my_seller_id() returns uuid language sql stable security definer set search_path='' as $$ select id from public.sellers where owner_user_id=auth.uid() $$;
create function public.house_seller_id() returns uuid language sql stable security definer set search_path='' as $$ select id from public.sellers where is_house $$;
create function public.make_slug(p text) returns text language sql immutable set search_path='' as $$ select trim(both '-' from regexp_replace(lower(p),'[^a-z0-9]+','-','g')) $$;

create function public.apply_as_seller(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.sellers%rowtype; v_slug text;
begin
  if auth.uid() is null then raise exception 'Sign in to register as a seller.'; end if;
  if coalesce((p->>'agreement')::boolean,false) is not true then raise exception 'Accept the seller agreement to continue.'; end if;
  select * into s from public.sellers where owner_user_id=auth.uid() for update;
  if s.id is not null and s.status in('approved','suspended') then raise exception 'Your seller account is already %.',s.status; end if;
  if s.id is null then
    v_slug:=public.make_slug(p->>'business_name');
    if v_slug='' or exists(select 1 from public.sellers where slug=v_slug) then v_slug:=trim(both '-' from v_slug||'-'||substr(gen_random_uuid()::text,1,4)); end if;
    insert into public.sellers(owner_user_id,business_name,slug,about) values(auth.uid(),trim(p->>'business_name'),v_slug,nullif(trim(p->>'about'),'')) returning * into s;
  else
    update public.sellers set business_name=trim(p->>'business_name'),about=nullif(trim(p->>'about'),''),status='pending',review_note=null where id=s.id;
  end if;
  insert into public.seller_private(seller_id,contact_name,phone,email,gstin,pan,bank_holder,bank_account,bank_ifsc,address,pincode,agreement_accepted_at)
  values(s.id,trim(p->>'contact_name'),trim(p->>'phone'),trim(p->>'email'),nullif(upper(trim(p->>'gstin')),''),upper(trim(p->>'pan')),trim(p->>'bank_holder'),trim(p->>'bank_account'),upper(trim(p->>'bank_ifsc')),trim(p->>'address'),trim(p->>'pincode'),now())
  on conflict(seller_id) do update set contact_name=excluded.contact_name,phone=excluded.phone,email=excluded.email,gstin=excluded.gstin,pan=excluded.pan,bank_holder=excluded.bank_holder,
    bank_account=excluded.bank_account,bank_ifsc=excluded.bank_ifsc,address=excluded.address,pincode=excluded.pincode,agreement_accepted_at=now(),updated_at=now();
  if not exists(select 1 from public.warehouses where seller_id=s.id) then
    insert into public.warehouses(seller_id,name,address,pincode,phone) values(s.id,'Main pickup address',trim(p->>'address'),trim(p->>'pincode'),trim(p->>'phone'));
  end if;
  return s.id;
end $$;

---------------------------------------------------------------- categories and brands
alter table public.product_categories drop constraint if exists product_categories_name_key;
alter table public.product_categories add column if not exists parent_id uuid references public.product_categories(id) on delete restrict;
create index if not exists product_categories_parent_idx on public.product_categories(parent_id,sort_order);
do $$
declare tree jsonb := '[
 ["Jewellery","jewellery",["Earrings","Necklaces","Chains","Bracelets","Rings","Pendants","Anklets","Jewellery sets","Traditional jewellery","Fashion jewellery","Custom Jewellery"]],
 ["Fashion accessories","fashion-accessories",["Watches","Sunglasses","Wallets","Belts","Handbags","Backpacks","Caps","Hats","Scarves","Keychains","Brooches","Cufflinks"]],
 ["Women","women",["Hair clips","Hair bands","Scrunchies","Clutches","Makeup pouches"]],
 ["Men","men",["Grooming accessories"]],
 ["Mobile and tech","mobile-and-tech",["Phone cases","Screen protectors","Phone stands","Charging accessories","Cable organisers","Laptop sleeves","Laptop bags","Earbud cases","Tech organisers"]],
 ["Travel","travel",["Passport holders","Luggage tags","Travel organisers","Travel pouches","Toiletry bags","Packing organisers"]],
 ["Gifts","gifts",["Birthday gifts","Anniversary gifts","Couple accessories","Gift sets","Personalised accessories"]]]';
 g jsonb; c text; pid uuid; i int:=0; j int;
begin
  for g in select value from jsonb_array_elements(tree) loop
    i:=i+1;
    insert into public.product_categories(name,slug,sort_order) values(g->>0,g->>1,i*10) on conflict(slug) do update set sort_order=excluded.sort_order returning id into pid;
    j:=0;
    for c in select jsonb_array_elements_text(g->2) loop
      j:=j+1;
      insert into public.product_categories(name,slug,parent_id,sort_order) values(c,public.make_slug(c),pid,j*10)
      on conflict(slug) do update set parent_id=coalesce(public.product_categories.parent_id,excluded.parent_id);
    end loop;
  end loop;
end $$;
create table public.brands (
  id uuid primary key default gen_random_uuid(), name text not null unique, slug text not null unique, is_active boolean not null default true, created_at timestamptz not null default now()
);

---------------------------------------------------------------- products
alter table public.products
  add column seller_id uuid references public.sellers(id) on delete restrict,
  add column brand_id uuid references public.brands(id) on delete set null,
  add column approval_status text not null default 'approved' check (approval_status in ('draft','pending','approved','rejected')),
  add column review_note text,
  add column audience text not null default 'everyone' check (audience in ('everyone','women','men','kids')),
  add column colour text, add column size text, add column dimensions text, add column weight_grams integer check (weight_grams>0),
  add column warranty text, add column return_days integer not null default 7 check (return_days between 0 and 60),
  add column cod_allowed boolean not null default true,
  add column specs jsonb not null default '{}', add column tags text[] not null default '{}',
  add column video_url text check (video_url is null or video_url ~ '^https://'),
  add column sale_price_paise integer check (sale_price_paise>0), add column sale_starts_at timestamptz, add column sale_ends_at timestamptz,
  add column low_stock_threshold integer not null default 3 check (low_stock_threshold>=0),
  add column gst_bps integer not null default 0 check (gst_bps between 0 and 4000), add column hsn_code text,
  add column sold_count integer not null default 0, add column view_count integer not null default 0,
  add column rating_avg numeric(3,2), add column rating_count integer not null default 0,
  add column search tsvector;
update public.products set seller_id=public.house_seller_id() where seller_id is null;
alter table public.products alter column seller_id set not null, alter column seller_id set default public.house_seller_id();
create index products_seller_idx on public.products(seller_id);
create index products_brand_idx on public.products(brand_id);
create index products_search_idx on public.products using gin(search);
create index products_name_trgm on public.products using gin(name extensions.gin_trgm_ops);
create index products_live_idx on public.products(created_at desc) where is_active and approval_status='approved';

create table public.product_category_links (
  product_id uuid not null references public.products(id) on delete cascade, category_id uuid not null references public.product_categories(id) on delete cascade, primary key(product_id,category_id)
);
create index product_category_links_category_idx on public.product_category_links(category_id);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
  colour text, size text, sku text unique, price_paise integer check (price_paise>0),
  stock_quantity integer not null default 0 check (stock_quantity>=0), is_active boolean not null default true, sort_order integer not null default 0,
  check (coalesce(colour,size) is not null)
);
create unique index product_variants_option_idx on public.product_variants(product_id,coalesce(lower(colour),''),coalesce(lower(size),''));
create index products_colour_idx on public.products(lower(colour));

-- A product with variants always shows the sum of its variants' stock.
create function public.sync_variant_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare pid uuid:=coalesce(new.product_id,old.product_id);
begin
  update public.products p set stock_quantity=(select coalesce(sum(v.stock_quantity),0) from public.product_variants v where v.product_id=pid and v.is_active) where p.id=pid
    and exists(select 1 from public.product_variants v where v.product_id=pid);
  return null;
end $$;
create trigger product_variants_sync after insert or update or delete on public.product_variants for each row execute function public.sync_variant_stock();

create function public.product_before_write() returns trigger language plpgsql security definer set search_path='' as $$
declare staff boolean:=auth.uid() is null or public.has_perm('catalogue'); mine uuid;
begin
  new.search:=to_tsvector('simple'::regconfig,concat_ws(' ',new.name,new.colour,new.material,new.short_description,array_to_string(new.tags,' '),
    (select name from public.brands where id=new.brand_id),(select name from public.product_categories where id=new.category_id),nullif(new.audience,'everyone')))
    || to_tsvector('english'::regconfig,concat_ws(' ',new.name,new.short_description,array_to_string(new.tags,' '),(select name from public.product_categories where id=new.category_id)));
  -- Sellers write through RLS, but the moderation and performance columns are never theirs to set.
  if not staff and pg_trigger_depth()=1 and current_setting('kc.internal',true) is distinct from 'on' then
    mine:=public.my_seller_id();
    if mine is null or not exists(select 1 from public.sellers where id=mine and status='approved') then raise exception 'Your seller account is not approved yet.'; end if;
    new.seller_id:=mine; new.is_featured:=false;
    if tg_op='INSERT' then
      if new.approval_status<>'draft' then new.approval_status:='pending'; end if;
      new.sold_count:=0; new.view_count:=0; new.rating_avg:=null; new.rating_count:=0; new.review_note:=null; new.is_active:=true;
    else
      new.is_featured:=old.is_featured; new.sold_count:=old.sold_count; new.view_count:=old.view_count; new.rating_avg:=old.rating_avg; new.rating_count:=old.rating_count; new.review_note:=old.review_note;
      -- Changing what shoppers read sends a listing back for review. Price, stock and visibility do not.
      if (new.name,new.description,new.short_description,new.category_id,new.brand_id,new.material) is distinct from (old.name,old.description,old.short_description,old.category_id,old.brand_id,old.material)
         and new.approval_status<>'draft' then new.approval_status:='pending';
      elsif new.approval_status is distinct from old.approval_status and new.approval_status not in('draft','pending') then new.approval_status:=old.approval_status; end if;
    end if;
  end if;
  return new;
end $$;
create trigger products_before_write before insert or update on public.products for each row execute function public.product_before_write();
update public.products set name=name;

create function public.effective_price(p public.products) returns integer language sql stable set search_path='' as $$
  select case when p.sale_price_paise is not null and p.sale_price_paise<p.price_paise and coalesce(p.sale_starts_at,'-infinity')<=now() and coalesce(p.sale_ends_at,'infinity')>now()
    then p.sale_price_paise else p.price_paise end $$;
create function public.product_is_live(p uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.products x join public.sellers s on s.id=x.seller_id where x.id=p and x.is_active and x.approval_status='approved' and s.status='approved') $$;

create function public.approve_product(p_id uuid,p_approve boolean,p_note text default null) returns void language plpgsql security definer set search_path='' as $$
declare r record;
begin
  perform public.require_perm('catalogue');
  if not p_approve and length(trim(coalesce(p_note,'')))<5 then raise exception 'Tell the seller what to change.'; end if;
  update public.products set approval_status=case when p_approve then 'approved' else 'rejected' end,review_note=case when p_approve then null else trim(p_note) end where id=p_id returning name,seller_id into r;
  if not found then raise exception 'Product not found.'; end if;
  perform public.audit(case when p_approve then 'approve' else 'reject' end,'products',p_id::text,jsonb_build_object('note',p_note));
  perform public.notify_user((select owner_user_id from public.sellers where id=r.seller_id),
    case when p_approve then 'Listing approved' else 'Listing needs changes' end,r.name||coalesce(': '||nullif(trim(p_note),''),''),'/seller/products/'||p_id);
end $$;
create function public.review_seller(p_id uuid,p_status text,p_note text default null,p_commission_bps integer default null) returns void language plpgsql security definer set search_path='' as $$
declare s public.sellers%rowtype; was text;
begin
  perform public.require_perm('sellers');
  if p_status not in('approved','rejected','suspended') then raise exception 'Unknown seller status.'; end if;
  if p_status<>'approved' and length(trim(coalesce(p_note,'')))<5 then raise exception 'Give the seller a reason.'; end if;
  select status into was from public.sellers where id=p_id;
  update public.sellers set status=p_status,review_note=nullif(trim(p_note),''),commission_bps=coalesce(p_commission_bps,commission_bps),
    approved_at=case when p_status='approved' then coalesce(approved_at,now()) else approved_at end where id=p_id and not is_house returning * into s;
  if not found then raise exception 'Seller not found.'; end if;
  perform public.audit(p_status,'sellers',p_id::text,jsonb_build_object('note',p_note,'commission_bps',s.commission_bps));
  if was is distinct from p_status then perform public.notify_user(s.owner_user_id,'Seller account '||p_status,coalesce(nullif(trim(p_note),''),'You can start listing products now.'),'/seller');
  else perform public.notify_user(s.owner_user_id,'Your commission is now '||trim(to_char(s.commission_bps/100.0,'FM990.0#'),'.')||'%','It applies to new orders.','/seller/finance'); end if;
end $$;

---------------------------------------------------------------- notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text, href text, read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id,created_at desc);
create table public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade, email_orders boolean not null default true, email_offers boolean not null default false,
  price_drops boolean not null default true, back_in_stock boolean not null default true, updated_at timestamptz not null default now()
);
create function public.notify_user(p_user uuid,p_title text,p_body text,p_href text) returns void language sql security definer set search_path='' as $$
  insert into public.notifications(user_id,title,body,href) select p_user,p_title,p_body,p_href where p_user is not null $$;

---------------------------------------------------------------- row level security
do $$ declare r record; begin
  -- Replace the earlier catalogue policies as a set: permissive policies add up, so a leftover one would expose unapproved listings.
  for r in select policyname,tablename from pg_policies where schemaname='public' and tablename in('products','product_images','product_categories') loop
    execute format('drop policy %I on public.%I',r.policyname,r.tablename); end loop;
  for r in select unnest(array['role_permissions','staff_members','audit_logs','store_settings','sellers','seller_private','seller_documents','warehouses','brands','product_category_links','product_variants','notifications','notification_preferences']) t loop
    execute format('alter table public.%I enable row level security',r.t); end loop;
  for r in select unnest(array['product_categories','brands','store_settings','staff_members','promo_codes']) t loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',r.t||'_audit',r.t); end loop;
end $$;
create policy "read" on public.role_permissions for select to authenticated using (true);
create policy "read" on public.staff_members for select to authenticated using (user_id=(select auth.uid()) or (select public.has_perm('*')));
create policy "super admin writes" on public.staff_members for all to authenticated using ((select public.has_perm('*'))) with check ((select public.has_perm('*')));
create policy "staff read" on public.audit_logs for select to authenticated using ((select public.has_perm('analytics')));
create policy "read" on public.store_settings for select using (true);
create policy "staff write" on public.store_settings for update to authenticated using ((select public.has_perm('finance'))) with check ((select public.has_perm('finance')));
create policy "read approved" on public.sellers for select using (status='approved' or owner_user_id=(select auth.uid()) or (select public.has_perm('sellers')) or (select public.has_perm('catalogue')) or (select public.has_perm('orders')) or (select public.has_perm('finance')));
create policy "own or reviewer" on public.seller_private for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('sellers')) or (select public.has_perm('finance')));
create policy "own or reviewer" on public.seller_documents for select to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('sellers')));
create policy "own insert" on public.seller_documents for insert to authenticated with check (seller_id=(select public.my_seller_id()) and path like 'sellers/'||seller_id||'/%');
create policy "own or logistics" on public.warehouses for all to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('logistics'))) with check (seller_id=(select public.my_seller_id()) or (select public.has_perm('logistics')));
create policy "read" on public.product_categories for select using (is_active or (select public.has_perm('catalogue')));
create policy "staff insert" on public.product_categories for insert to authenticated with check ((select public.has_perm('catalogue')));
create policy "staff update" on public.product_categories for update to authenticated using ((select public.has_perm('catalogue')));
create policy "staff delete" on public.product_categories for delete to authenticated using ((select public.has_perm('catalogue')));
create policy "read" on public.brands for select using (is_active or (select public.has_perm('catalogue')));
create policy "staff write" on public.brands for all to authenticated using ((select public.has_perm('catalogue'))) with check ((select public.has_perm('catalogue')));
create policy "read" on public.products for select using (
  (is_active and approval_status='approved' and seller_id in(select id from public.sellers where status='approved'))
  or seller_id=(select public.my_seller_id()) or (select public.has_perm('catalogue')) or (select public.has_perm('orders')));
create policy "insert" on public.products for insert to authenticated with check (seller_id=(select public.my_seller_id()) or (select public.has_perm('catalogue')));
create policy "update" on public.products for update to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('catalogue'))) with check (seller_id=(select public.my_seller_id()) or (select public.has_perm('catalogue')));
create policy "delete" on public.products for delete to authenticated using (seller_id=(select public.my_seller_id()) or (select public.has_perm('catalogue')));
create function public.can_edit_product(p uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.has_perm('catalogue') or exists(select 1 from public.products where id=p and seller_id=public.my_seller_id()) $$;
do $$ declare t text; begin
  foreach t in array array['product_images','product_variants','product_category_links'] loop
    execute format('create policy "read" on public.%I for select using (public.product_is_live(product_id) or public.can_edit_product(product_id))',t);
    execute format('create policy "insert" on public.%I for insert to authenticated with check (public.can_edit_product(product_id))',t);
    execute format('create policy "update" on public.%I for update to authenticated using (public.can_edit_product(product_id)) with check (public.can_edit_product(product_id))',t);
    execute format('create policy "delete" on public.%I for delete to authenticated using (public.can_edit_product(product_id))',t);
  end loop;
end $$;
create policy "own" on public.notifications for select to authenticated using (user_id=(select auth.uid()));
create policy "own update" on public.notifications for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "own" on public.notification_preferences for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

---------------------------------------------------------------- storage
drop policy if exists "Store admins upload product photos" on storage.objects;
drop policy if exists "Store admins update product photos" on storage.objects;
drop policy if exists "Store admins delete product photos" on storage.objects;
create policy "Upload own product photos" on storage.objects for insert to authenticated with check (bucket_id='product-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then public.can_edit_product(((storage.foldername(name))[1])::uuid) else public.has_perm('catalogue') end);
create policy "Change own product photos" on storage.objects for update to authenticated using (bucket_id='product-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then public.can_edit_product(((storage.foldername(name))[1])::uuid) else public.has_perm('catalogue') end);
create policy "Remove own product photos" on storage.objects for delete to authenticated using (bucket_id='product-images' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then public.can_edit_product(((storage.foldername(name))[1])::uuid) else public.has_perm('catalogue') end);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('private-documents','private-documents',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('customer-photos','customer-photos',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy "Seller documents: upload own" on storage.objects for insert to authenticated with check (bucket_id='private-documents' and (storage.foldername(name))[1]='sellers' and (storage.foldername(name))[2]=public.my_seller_id()::text);
create policy "Seller documents: read own or reviewer" on storage.objects for select to authenticated using (bucket_id='private-documents' and ((storage.foldername(name))[2]=public.my_seller_id()::text or public.has_perm('sellers')));
create policy "Customer photos: upload own" on storage.objects for insert to authenticated with check (bucket_id='customer-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Customer photos: read" on storage.objects for select using (bucket_id='customer-photos');
