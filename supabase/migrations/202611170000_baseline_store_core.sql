-- KURINJI CREATIONS — baseline reconstruction.
--
-- The production project was originally built with SQL applied outside version
-- control. Later migrations reference objects that were never committed
-- (store_admins, store_orders, store_loyalty_redemptions, the loyalty
-- reservation RPCs and two product columns). This file recreates them so a
-- fresh development / preview database can be built from the repository.
--
-- Every statement is idempotent ("if not exists" / guarded DO blocks), so
-- running it against the existing production database changes nothing.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Catalogue (previously supabase/setup/catalogue.sql)
-- ---------------------------------------------------------------------------
create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.product_categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  short_description text,
  description text,
  price_paise integer not null check (price_paise >= 0),
  compare_at_price_paise integer check (compare_at_price_paise is null or compare_at_price_paise >= price_paise),
  sku text unique,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  material text,
  care_instructions text,
  is_featured boolean not null default false,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.products add column if not exists allows_customization boolean not null default false;
alter table public.products add column if not exists customization_notes text;

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists products_active_category_idx on public.products (is_active, category_id, created_at desc);
create index if not exists products_category_id_idx on public.products (category_id);
create index if not exists product_images_product_sort_idx on public.product_images (product_id, sort_order);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists product_categories_set_updated_at on public.product_categories;
create trigger product_categories_set_updated_at before update on public.product_categories
for each row execute function public.set_updated_at();
drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();

alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
-- Policies for these tables are (re)defined in 202612140001_unify_admin_authorization.sql.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Private bucket for customer customisation reference photos (server uploads only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customisation-references', 'customisation-references', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Store administrators (authorization source of truth)
-- ---------------------------------------------------------------------------
create table if not exists public.store_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.store_admins enable row level security;

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create sequence if not exists public.store_orders_order_number_seq start with 1001;

create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint not null unique default nextval('public.store_orders_order_number_seq'),
  customer_name text not null,
  phone text not null,
  email text,
  address text,
  customer_note text,
  items jsonb not null default '[]'::jsonb,
  subtotal_paise integer not null check (subtotal_paise >= 0),
  status text not null default 'new',
  payment_status text not null default 'pending',
  admin_note text,
  razorpay_order_id text unique,
  razorpay_payment_id text,
  razorpay_signature text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.store_orders_order_number_seq owned by public.store_orders.order_number;
alter table public.store_orders add column if not exists loyalty_points_redeemed integer not null default 0;
alter table public.store_orders add column if not exists loyalty_discount_paise integer not null default 0;
alter table public.store_orders add column if not exists loyalty_redemption_status text;
alter table public.store_orders enable row level security;
create index if not exists store_orders_created_idx on public.store_orders (created_at desc);
create index if not exists store_orders_phone_idx on public.store_orders (phone);

-- ---------------------------------------------------------------------------
-- Loyalty point reservations made during checkout
-- (account_id FK is attached once store_loyalty_accounts exists, in 202612140002)
-- ---------------------------------------------------------------------------
create table if not exists public.store_loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.store_orders(id) on delete cascade,
  account_id uuid not null,
  points integer not null check (points > 0),
  discount_paise integer not null check (discount_paise > 0),
  status text not null default 'reserved' check (status in ('reserved','consumed','released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_loyalty_redemptions enable row level security;
revoke all on public.store_loyalty_redemptions from anon, authenticated;

-- Loyalty RPCs: created only when missing so the production versions are untouched.
do $outer$
begin
  -- The loyalty tables these functions use are created by later migrations.
  perform set_config('check_function_bodies', 'off', true);
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'reserve_store_loyalty_points') then
    execute $fn$
    create function public.reserve_store_loyalty_points(p_order_id uuid, p_phone text, p_requested_points integer)
    returns table(points_redeemed integer, discount_paise integer)
    language plpgsql security definer set search_path = public as $body$
    declare
      o public.store_orders%rowtype;
      a public.store_loyalty_accounts%rowtype;
      normalized_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
      max_points integer;
      pts integer;
    begin
      if p_requested_points is null or p_requested_points <= 0 then
        raise exception 'Enter a valid number of loyalty points';
      end if;
      select * into o from public.store_orders where id = p_order_id for update;
      if not found then raise exception 'Order not found'; end if;
      if o.payment_status <> 'pending' then raise exception 'Order is not awaiting payment'; end if;
      if exists (select 1 from public.store_loyalty_redemptions r where r.order_id = p_order_id) then
        raise exception 'Points are already reserved for this order';
      end if;
      select * into a from public.store_loyalty_accounts where phone = normalized_phone for update;
      if not found then raise exception 'No loyalty account was found for this phone number'; end if;
      -- 10 points = Rs 1 (10 paise per point); at most 20% of the order after promotions.
      max_points := floor((o.subtotal_paise - coalesce(o.discount_paise, 0))::numeric / 50)::integer;
      pts := least(p_requested_points, a.points_balance, max_points);
      if pts <= 0 then raise exception 'Not enough loyalty points are available for this order'; end if;
      update public.store_loyalty_accounts set points_balance = points_balance - pts, updated_at = now() where id = a.id;
      insert into public.store_loyalty_redemptions(order_id, account_id, points, discount_paise)
        values (p_order_id, a.id, pts, pts * 10);
      update public.store_orders set loyalty_points_redeemed = pts, loyalty_discount_paise = pts * 10,
        loyalty_redemption_status = 'reserved' where id = p_order_id;
      return query select pts, pts * 10;
    end;
    $body$;
    $fn$;
    revoke all on function public.reserve_store_loyalty_points(uuid, text, integer) from public, anon, authenticated;
    grant execute on function public.reserve_store_loyalty_points(uuid, text, integer) to service_role;
  end if;

  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'release_store_loyalty_redemption') then
    execute $fn$
    create function public.release_store_loyalty_redemption(p_order_id uuid, p_razorpay_order_id text)
    returns boolean
    language plpgsql security definer set search_path = public as $body$
    declare
      o public.store_orders%rowtype;
      r public.store_loyalty_redemptions%rowtype;
    begin
      select * into o from public.store_orders where id = p_order_id for update;
      if not found then return false; end if;
      if o.payment_status = 'paid' then return false; end if;
      if p_razorpay_order_id is not null and o.razorpay_order_id is distinct from p_razorpay_order_id then
        return false;
      end if;
      select * into r from public.store_loyalty_redemptions where order_id = p_order_id for update;
      if found and r.status = 'reserved' then
        update public.store_loyalty_accounts set points_balance = points_balance + r.points, updated_at = now()
          where id = r.account_id;
        update public.store_loyalty_redemptions set status = 'released', updated_at = now() where id = r.id;
        update public.store_orders set loyalty_redemption_status = 'released' where id = p_order_id;
      end if;
      return true;
    end;
    $body$;
    $fn$;
    revoke all on function public.release_store_loyalty_redemption(uuid, text) from public, anon, authenticated;
    grant execute on function public.release_store_loyalty_redemption(uuid, text) to service_role;
  end if;
end
$outer$;
