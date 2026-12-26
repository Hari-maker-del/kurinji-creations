-- Reconstructed baseline. These objects exist in the hosted project but were never committed, so the
-- later migrations could not be replayed on a new database. Everything is "if not exists": on the
-- hosted project this file changes nothing that is already there.
create table if not exists public.store_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.store_admins enable row level security;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='store_admins') then
    create policy "Admins see own membership" on public.store_admins for select to authenticated using (user_id=(select auth.uid()));
  end if;
end $$;

create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 1001) unique,
  customer_name text not null,
  phone text not null,
  email text,
  address text,
  customer_note text,
  items jsonb not null default '[]',
  subtotal_paise integer not null default 0,
  status text not null default 'new',
  payment_status text not null default 'pending',
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_orders enable row level security;
alter table public.store_orders
  add column if not exists loyalty_points_redeemed integer not null default 0,
  add column if not exists loyalty_discount_paise integer not null default 0,
  add column if not exists loyalty_redemption_status text;

create table if not exists public.store_loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.store_orders(id) on delete cascade,
  account_id uuid not null,
  points integer not null check (points>0),
  discount_paise integer not null,
  status text not null default 'reserved' check (status in ('reserved','consumed','released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_loyalty_redemptions enable row level security;

alter table public.products
  add column if not exists allows_customization boolean not null default false,
  add column if not exists customization_notes text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('customisation-references','customisation-references',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
