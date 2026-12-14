-- KURINJI CREATIONS — commerce schema completion.
-- Naming: existing production tables keep their names to protect live data:
--   categories          -> public.product_categories (kind = 'category' | 'collection')
--   orders              -> public.store_orders
--   coupons             -> public.promo_codes
--   coupon_redemptions  -> public.store_promo_redemptions
--   inventory           -> products.stock_quantity / product_variants.stock_quantity
--                          with public.store_inventory_logs as the movement ledger
-- All money is stored as integer paise (exact, no floating point).

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Catalogue extensions
-- ---------------------------------------------------------------------------
alter table public.product_categories
  add column if not exists kind text not null default 'category',
  add column if not exists show_on_home boolean not null default false,
  add column if not exists seo_title text,
  add column if not exists seo_description text;
do $$ begin
  alter table public.product_categories add constraint product_categories_kind_check check (kind in ('category','collection'));
exception when duplicate_object then null; end $$;

alter table public.products
  add column if not exists colour text,
  add column if not exists occasion text[] not null default '{}',
  add column if not exists dimensions text,
  add column if not exists weight_grams numeric(10,2) check (weight_grams is null or weight_grams >= 0),
  add column if not exists is_new_arrival boolean not null default false,
  add column if not exists sales_count integer not null default 0,
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists archived_at timestamptz;

alter table public.products add column if not exists search_vector tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(material, '') || ' ' || coalesce(colour, '') || ' ' || coalesce(sku, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(short_description, '') || ' ' || coalesce(description, '')), 'C')
  ) stored;

create index if not exists products_search_idx on public.products using gin (search_vector);
create index if not exists products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create index if not exists products_active_price_idx on public.products (is_active, price_paise);
create index if not exists products_active_sales_idx on public.products (is_active, sales_count desc);
create index if not exists products_occasion_idx on public.products using gin (occasion);

-- Many-to-many: products may belong to several curated collections.
create table if not exists public.product_collections (
  product_id uuid not null references public.products(id) on delete cascade,
  collection_id uuid not null references public.product_categories(id) on delete cascade,
  sort_order integer not null default 0,
  primary key (product_id, collection_id)
);
create index if not exists product_collections_collection_idx on public.product_collections (collection_id, sort_order);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  sku text unique,
  price_paise integer check (price_paise is null or price_paise >= 0),
  compare_at_price_paise integer check (compare_at_price_paise is null or compare_at_price_paise >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  attributes jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_variants_product_idx on public.product_variants (product_id, sort_order);
drop trigger if exists product_variants_set_updated_at on public.product_variants;
create trigger product_variants_set_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

alter table public.store_inventory_logs add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
alter table public.store_stock_adjustments add column if not exists restocked_at timestamptz;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^\+?[0-9]{10,15}$'),
  email text,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    left(nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), ''), 120),
    new.email,
    case when coalesce(new.phone, '') ~ '^\+?[0-9]{10,15}$' then new.phone else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text check (label is null or length(label) <= 40),
  full_name text not null check (length(trim(full_name)) between 2 and 100),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  line1 text not null check (length(trim(line1)) between 3 and 200),
  line2 text check (line2 is null or length(line2) <= 200),
  landmark text check (landmark is null or length(landmark) <= 120),
  city text not null check (length(trim(city)) between 2 and 80),
  state text not null check (length(trim(state)) between 2 and 80),
  postal_code text not null check (postal_code ~ '^[1-9][0-9]{5}$'),
  country text not null default 'IN' check (country = 'IN'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists addresses_user_idx on public.addresses (user_id);
create unique index if not exists addresses_one_default_per_user on public.addresses (user_id) where is_default;
drop trigger if exists addresses_set_updated_at on public.addresses;
create trigger addresses_set_updated_at before update on public.addresses
  for each row execute function public.set_updated_at();

create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cart_items_unique_line unique nulls not distinct (cart_id, product_id, variant_id)
);
create index if not exists cart_items_cart_idx on public.cart_items (cart_id);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references public.wishlists(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (wishlist_id, product_id)
);
create index if not exists wishlist_items_wishlist_idx on public.wishlist_items (wishlist_id);

-- ---------------------------------------------------------------------------
-- Orders, items, payments, refunds
-- ---------------------------------------------------------------------------
alter table public.store_orders
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists shipping_paise integer not null default 0 check (shipping_paise >= 0),
  add column if not exists shipping_address jsonb,
  add column if not exists shipping_method text,
  add column if not exists tracking_carrier text,
  add column if not exists tracking_number text,
  add column if not exists tracking_url text,
  add column if not exists shipped_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancellation_reason text,
  add column if not exists refunded_paise integer not null default 0 check (refunded_paise >= 0),
  add column if not exists checkout_token uuid,
  add column if not exists source text not null default 'checkout',
  add column if not exists whatsapp_opt_in boolean not null default false;

alter table public.store_orders add column if not exists payable_paise integer
  generated always as (subtotal_paise - coalesce(discount_paise, 0) - coalesce(loyalty_discount_paise, 0) + coalesce(shipping_paise, 0)) stored;

create unique index if not exists store_orders_checkout_token_idx on public.store_orders (checkout_token) where checkout_token is not null;
create index if not exists store_orders_user_idx on public.store_orders (user_id, created_at desc);
create index if not exists store_orders_status_idx on public.store_orders (status, created_at desc);
create index if not exists store_orders_payment_status_idx on public.store_orders (payment_status, created_at desc);

-- Replace any legacy status checks with the full lifecycle. 'new' is the stored
-- value for "Pending" (kept for compatibility with existing rows and code).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.store_orders'::regclass and contype = 'c'
             and (pg_get_constraintdef(oid) ilike '%status%' and pg_get_constraintdef(oid) not ilike '%loyalty%')
  loop
    execute format('alter table public.store_orders drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.store_orders add constraint store_orders_status_check
  check (status in ('new','confirmed','processing','shipped','out_for_delivery','delivered','cancelled','returned')) not valid;
alter table public.store_orders add constraint store_orders_payment_status_check
  check (payment_status in ('pending','paid','failed','refunded','partially_refunded')) not valid;

drop trigger if exists store_orders_set_updated_at on public.store_orders;
create trigger store_orders_set_updated_at before update on public.store_orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_name text,
  sku text,
  unit_price_paise integer not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity between 1 and 10),
  line_total_paise integer not null check (line_total_paise >= 0),
  created_at timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_product_idx on public.order_items (product_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders(id) on delete cascade,
  provider text not null default 'razorpay',
  razorpay_order_id text,
  razorpay_payment_id text unique,
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR',
  status text not null check (status in ('created','authorized','captured','failed','refunded','partially_refunded')),
  method text,
  error_code text,
  error_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders(id) on delete cascade,
  razorpay_payment_id text not null,
  razorpay_refund_id text unique,
  amount_paise integer not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending','processed','failed')),
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists refunds_order_idx on public.refunds (order_id);
drop trigger if exists refunds_set_updated_at on public.refunds;
create trigger refunds_set_updated_at before update on public.refunds
  for each row execute function public.set_updated_at();

create table if not exists public.razorpay_webhook_events (
  event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Reviews, marketing and content
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  order_id uuid references public.store_orders(id) on delete set null,
  author_name text not null check (length(trim(author_name)) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  title text check (title is null or length(title) <= 120),
  body text not null check (length(trim(body)) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index if not exists reviews_product_status_idx on public.reviews (product_id, status, created_at desc);
drop trigger if exists reviews_set_updated_at on public.reviews;
create trigger reviews_set_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null default 'hero' check (placement in ('hero','promo')),
  eyebrow text,
  title text not null,
  subtitle text,
  image_url text not null,
  image_alt text,
  link_url text check (link_url is null or link_url ~ '^(/|https://)'),
  cta_label text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists banners_set_updated_at on public.banners;
create trigger banners_set_updated_at before update on public.banners
  for each row execute function public.set_updated_at();

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  status text not null default 'subscribed' check (status in ('subscribed','unsubscribed')),
  source text,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists newsletter_subscribers_email_idx on public.newsletter_subscribers (lower(email));

create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

create table if not exists public.content_pages (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,60}$'),
  title text not null,
  body text not null default '',
  is_published boolean not null default false,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
drop trigger if exists content_pages_set_updated_at on public.content_pages;
create trigger content_pages_set_updated_at before update on public.content_pages
  for each row execute function public.set_updated_at();

create table if not exists public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index if not exists admin_audit_logs_entity_idx on public.admin_audit_logs (entity_type, entity_id);

create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null
);

-- Notification events gain a channel (email / whatsapp).
alter table public.store_notification_events add column if not exists channel text not null default 'email';
alter table public.store_notification_events add column if not exists recipient_phone text;
do $$ begin
  alter table public.store_notification_events drop constraint if exists store_notification_events_order_id_event_type_key;
  alter table public.store_notification_events add constraint store_notification_events_order_event_channel_key unique (order_id, event_type, channel);
exception when duplicate_table or duplicate_object then null; end $$;
do $$ begin
  alter table public.store_notification_events add constraint store_notification_events_channel_check check (channel in ('email','whatsapp'));
exception when duplicate_object then null; end $$;

-- Loyalty ledger accepts redemption/reversal entries.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.store_loyalty_ledger'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%event_type%'
  loop
    execute format('alter table public.store_loyalty_ledger drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.store_loyalty_ledger add constraint store_loyalty_ledger_event_type_check
  check (event_type in ('order_reward','admin_adjustment','referral_bonus','redemption','redemption_release','order_reversal')) not valid;

do $$ begin
  alter table public.store_loyalty_redemptions add constraint store_loyalty_redemptions_account_fk
    foreign key (account_id) references public.store_loyalty_accounts(id) on delete cascade;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.product_collections enable row level security;
alter table public.product_variants enable row level security;
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.razorpay_webhook_events enable row level security;
alter table public.reviews enable row level security;
alter table public.banners enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.site_settings enable row level security;
alter table public.content_pages enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.rate_limits enable row level security;

-- Server-only tables: no browser access at all.
revoke all on public.razorpay_webhook_events, public.rate_limits, public.newsletter_subscribers from anon, authenticated;

-- Catalogue extras
drop policy if exists "Read collections of active products or admin" on public.product_collections;
create policy "Read collections of active products or admin" on public.product_collections
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.is_active)
    or (select public.is_store_admin()));
drop policy if exists "Admins manage product collections" on public.product_collections;
create policy "Admins manage product collections" on public.product_collections
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

drop policy if exists "Read active variants of active products or admin" on public.product_variants;
create policy "Read active variants of active products or admin" on public.product_variants
  for select to anon, authenticated using (
    (is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active))
    or (select public.is_store_admin()));
drop policy if exists "Admins manage variants" on public.product_variants;
create policy "Admins manage variants" on public.product_variants
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

-- Profiles: customers read their own and may update only safe columns.
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, marketing_opt_in) on public.profiles to authenticated;
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_store_admin()));
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Addresses, carts, wishlists: owner only.
revoke all on public.addresses, public.carts, public.cart_items, public.wishlists, public.wishlist_items from anon;
drop policy if exists "Users manage own addresses" on public.addresses;
create policy "Users manage own addresses" on public.addresses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own cart" on public.carts;
create policy "Users manage own cart" on public.carts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own cart items" on public.cart_items;
create policy "Users manage own cart items" on public.cart_items
  for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));
drop policy if exists "Users manage own wishlist" on public.wishlists;
create policy "Users manage own wishlist" on public.wishlists
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own wishlist items" on public.wishlist_items;
create policy "Users manage own wishlist items" on public.wishlist_items
  for all to authenticated
  using (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = (select auth.uid())));

-- Orders: customers can read their own orders (never write).
drop policy if exists "Customers read own orders" on public.store_orders;
create policy "Customers read own orders" on public.store_orders
  for select to authenticated using (user_id is not null and user_id = (select auth.uid()));

revoke all on public.order_items, public.payments, public.refunds from anon;
revoke insert, update, delete on public.order_items, public.payments, public.refunds from authenticated;
grant select on public.order_items, public.payments, public.refunds to authenticated;
drop policy if exists "Read own or admin order items" on public.order_items;
create policy "Read own or admin order items" on public.order_items
  for select to authenticated using (
    (select public.is_store_admin())
    or exists (select 1 from public.store_orders o where o.id = order_id and o.user_id = (select auth.uid())));
drop policy if exists "Admins read payments" on public.payments;
create policy "Admins read payments" on public.payments
  for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins read refunds" on public.refunds;
create policy "Admins read refunds" on public.refunds
  for select to authenticated using ((select public.is_store_admin()));

-- Reviews: public reads approved; customers submit through the server (verified
-- purchase check); admins moderate.
revoke insert, update, delete on public.reviews from anon, authenticated;
grant update (status, is_featured) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
drop policy if exists "Read approved reviews or admin" on public.reviews;
create policy "Read approved reviews or admin" on public.reviews
  for select to anon, authenticated using (status = 'approved' or user_id = (select auth.uid()) or (select public.is_store_admin()));
drop policy if exists "Admins moderate reviews" on public.reviews;
create policy "Admins moderate reviews" on public.reviews
  for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
drop policy if exists "Admins delete reviews" on public.reviews;
create policy "Admins delete reviews" on public.reviews
  for delete to authenticated using ((select public.is_store_admin()));

-- Banners, settings, content pages.
drop policy if exists "Read live banners or admin" on public.banners;
create policy "Read live banners or admin" on public.banners
  for select to anon, authenticated using (
    (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
    or (select public.is_store_admin()));
drop policy if exists "Admins manage banners" on public.banners;
create policy "Admins manage banners" on public.banners
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

drop policy if exists "Read public settings or admin" on public.site_settings;
create policy "Read public settings or admin" on public.site_settings
  for select to anon, authenticated using (is_public or (select public.is_store_admin()));
drop policy if exists "Admins manage settings" on public.site_settings;
create policy "Admins manage settings" on public.site_settings
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

drop policy if exists "Read published pages or admin" on public.content_pages;
create policy "Read published pages or admin" on public.content_pages
  for select to anon, authenticated using (is_published or (select public.is_store_admin()));
drop policy if exists "Admins manage pages" on public.content_pages;
create policy "Admins manage pages" on public.content_pages
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

revoke insert, update, delete on public.admin_audit_logs from anon, authenticated;
revoke all on public.admin_audit_logs from anon;
drop policy if exists "Admins read audit log" on public.admin_audit_logs;
create policy "Admins read audit log" on public.admin_audit_logs
  for select to authenticated using ((select public.is_store_admin()));
