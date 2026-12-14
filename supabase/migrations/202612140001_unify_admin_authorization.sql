-- Single source of truth for administrator authorization: public.store_admins.
--
-- Previously product / category / image / storage policies trusted
-- auth.jwt()->app_metadata->store_role while the dashboard and API routes used
-- store_admins. This migration replaces every catalogue policy with
-- public.is_store_admin(), locks down store_admins and store_orders, and
-- removes any ability for browsers to insert or modify orders directly.

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to anon, authenticated, service_role;

-- Drop every existing policy on the tables whose policies are redefined below.
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('store_admins','store_orders','product_categories','products','product_images','promo_codes')
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

-- store_admins: a signed-in user may only see whether they themselves are an admin.
-- No insert/update/delete grants: nobody can promote themselves. Admins are
-- added by the owner with the service role / SQL editor.
alter table public.store_admins enable row level security;
revoke all on public.store_admins from anon, authenticated;
grant select on public.store_admins to authenticated;
create policy "Users can see their own admin membership" on public.store_admins
  for select to authenticated using (user_id = (select auth.uid()));

-- Catalogue: public reads published rows; admins manage everything.
create policy "Read active categories or admin" on public.product_categories
  for select to anon, authenticated using (is_active or (select public.is_store_admin()));
create policy "Admins insert categories" on public.product_categories
  for insert to authenticated with check ((select public.is_store_admin()));
create policy "Admins update categories" on public.product_categories
  for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
create policy "Admins delete categories" on public.product_categories
  for delete to authenticated using ((select public.is_store_admin()));

create policy "Read active products or admin" on public.products
  for select to anon, authenticated using (is_active or (select public.is_store_admin()));
create policy "Admins insert products" on public.products
  for insert to authenticated with check ((select public.is_store_admin()));
create policy "Admins update products" on public.products
  for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
create policy "Admins delete products" on public.products
  for delete to authenticated using ((select public.is_store_admin()));

create policy "Read images of active products or admin" on public.product_images
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.is_active)
    or (select public.is_store_admin()));
create policy "Admins insert product images" on public.product_images
  for insert to authenticated with check ((select public.is_store_admin()));
create policy "Admins update product images" on public.product_images
  for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
create policy "Admins delete product images" on public.product_images
  for delete to authenticated using ((select public.is_store_admin()));

create policy "Admins manage promo codes" on public.promo_codes
  for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
revoke all on public.promo_codes from anon;

-- Orders: no direct writes from browsers at all. Orders are created, priced and
-- updated exclusively by server routes using the service role.
alter table public.store_orders enable row level security;
revoke insert, update, delete, truncate on public.store_orders from anon, authenticated;
revoke all on public.store_orders from anon;
grant select on public.store_orders to authenticated;
create policy "Admins read all orders" on public.store_orders
  for select to authenticated using ((select public.is_store_admin()));

-- Storage: product photos.
drop policy if exists "Public can view product photos" on storage.objects;
drop policy if exists "Store admins upload product photos" on storage.objects;
drop policy if exists "Store admins update product photos" on storage.objects;
drop policy if exists "Store admins delete product photos" on storage.objects;
create policy "Public can view product photos" on storage.objects
  for select to anon, authenticated using (bucket_id in ('product-images','site-media'));
create policy "Store admins upload product photos" on storage.objects
  for insert to authenticated with check (bucket_id in ('product-images','site-media') and (select public.is_store_admin()));
create policy "Store admins update product photos" on storage.objects
  for update to authenticated using (bucket_id in ('product-images','site-media') and (select public.is_store_admin()))
  with check (bucket_id in ('product-images','site-media') and (select public.is_store_admin()));
create policy "Store admins delete product photos" on storage.objects
  for delete to authenticated using (bucket_id in ('product-images','site-media') and (select public.is_store_admin()));

-- Public bucket for banners / category images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Existing admin-only tables now use the same helper.
drop policy if exists "Admins can view inventory history" on public.store_inventory_logs;
create policy "Admins can view inventory history" on public.store_inventory_logs
  for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins can view loyalty accounts" on public.store_loyalty_accounts;
create policy "Admins can view loyalty accounts" on public.store_loyalty_accounts
  for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins can view loyalty ledger" on public.store_loyalty_ledger;
create policy "Admins can view loyalty ledger" on public.store_loyalty_ledger
  for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins can view referrals" on public.store_referrals;
create policy "Admins can view referrals" on public.store_referrals
  for select to authenticated using ((select public.is_store_admin()));
revoke insert, update, delete on public.store_inventory_logs, public.store_loyalty_accounts,
  public.store_loyalty_ledger, public.store_referrals from anon, authenticated;
