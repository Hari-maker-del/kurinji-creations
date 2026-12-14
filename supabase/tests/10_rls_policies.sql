-- RLS policy tests. Each block impersonates a role the way PostgREST does and
-- asserts what it can and cannot see or change.
\set ON_ERROR_STOP 1
reset role;

-- Fixtures (as the migration owner).
insert into auth.users (id, email, phone) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com', null),
  ('00000000-0000-0000-0000-00000000000b', 'alice@example.com', '919800000001'),
  ('00000000-0000-0000-0000-00000000000c', 'bob@example.com', '919800000002');
insert into public.store_admins (user_id) values ('00000000-0000-0000-0000-00000000000a');

insert into public.products (id, name, slug, price_paise, stock_quantity, is_active)
values ('10000000-0000-0000-0000-000000000001', 'Published Hoops', 'published-hoops', 49900, 5, true),
       ('10000000-0000-0000-0000-000000000002', 'Draft Pendant', 'draft-pendant', 99900, 5, false);
insert into public.product_images (product_id, image_url, is_primary)
values ('10000000-0000-0000-0000-000000000001', 'https://example.com/a.jpg', true),
       ('10000000-0000-0000-0000-000000000002', 'https://example.com/b.jpg', true);
insert into public.store_orders (id, customer_name, phone, items, subtotal_paise, user_id)
values ('20000000-0000-0000-0000-000000000001', 'Alice', '+91 98000 00001', '[]', 49900, '00000000-0000-0000-0000-00000000000b'),
       ('20000000-0000-0000-0000-000000000002', 'Bob', '+91 98000 00002', '[]', 49900, '00000000-0000-0000-0000-00000000000c');
insert into public.addresses (user_id, full_name, phone, line1, city, state, postal_code)
values ('00000000-0000-0000-0000-00000000000b', 'Alice', '9800000001', '12 Lake Road', 'Coimbatore', 'Tamil Nadu', '641001');

create or replace function pg_temp.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAILED: %', label; end if;
  raise notice 'ok - %', label;
end $$;

-- ---------------------------------------------------------------- anonymous
select test_login('anon');
select pg_temp.expect((select count(*) from public.products) = 1, 'anon sees only published products');
select pg_temp.expect((select count(*) from public.product_images) = 1, 'anon sees only images of published products');
do $$ begin
  if (select count(*) from public.store_orders) > 0 then raise exception 'FAILED: anon sees orders'; end if;
  raise notice 'ok - anon sees no orders';
exception when insufficient_privilege then raise notice 'ok - anon has no access to orders';
end $$;
select pg_temp.expect((select count(*) from public.content_pages) = 0, 'anon sees no unpublished policy pages');
select pg_temp.expect((select count(*) from public.site_settings where key = 'orders') = 0, 'anon cannot read private settings');
select pg_temp.expect((select count(*) from public.site_settings where key = 'shipping') = 1, 'anon can read public settings');
do $$ begin
  insert into public.store_orders (customer_name, phone, items, subtotal_paise) values ('x', '1234567890', '[]', 1);
  raise exception 'FAILED: anon inserted an order';
exception when insufficient_privilege then raise notice 'ok - anon cannot insert orders';
end $$;
do $$ begin
  update public.products set price_paise = 1;
  raise exception 'FAILED: anon could run update on products';
exception when insufficient_privilege then raise notice 'ok - anon cannot update products (privilege)';
  when others then
    if (select price_paise from public.products where slug = 'published-hoops') = 1 then raise exception 'FAILED: anon changed price'; end if;
    raise notice 'ok - anon cannot update products';
end $$;
do $$ begin
  perform public.confirm_paid_order_and_decrement_stock('20000000-0000-0000-0000-000000000001', 'pay_x', null);
  raise exception 'FAILED: anon executed confirm_paid_order_and_decrement_stock';
exception when insufficient_privilege then raise notice 'ok - anon cannot confirm payments';
end $$;
do $$ begin
  perform public.check_rate_limit('x', 1, 1);
  raise exception 'FAILED: anon executed check_rate_limit';
exception when insufficient_privilege then raise notice 'ok - anon cannot touch rate limits';
end $$;
select pg_temp.expect((select count(*) from public.search_products('hoops', 10)) = 1, 'search finds published product');
select pg_temp.expect((select count(*) from public.search_products('pendant', 10)) = 0, 'search hides draft product');
reset role;

-- ---------------------------------------------------------------- customer alice
select test_login('authenticated', '00000000-0000-0000-0000-00000000000b', '{"phone":"919800000001"}');
select pg_temp.expect((select count(*) from public.store_orders) = 1, 'customer sees only own order (RLS)');
select pg_temp.expect((select count(*) from public.get_my_store_orders()) = 1, 'get_my_store_orders returns own order only');
select pg_temp.expect((select count(*) from public.addresses) = 1, 'customer sees own address');
select pg_temp.expect((select count(*) from public.products) = 1, 'customer cannot see draft products');
select pg_temp.expect(not public.is_store_admin(), 'customer is not admin');
do $$ begin
  update public.store_orders set payment_status = 'paid', subtotal_paise = 1;
  raise exception 'FAILED: customer updated order';
exception when insufficient_privilege then raise notice 'ok - customer cannot change order totals/payment status';
end $$;
do $$ begin
  insert into public.store_admins (user_id) values ('00000000-0000-0000-0000-00000000000b');
  raise exception 'FAILED: customer promoted self';
exception when insufficient_privilege then raise notice 'ok - customer cannot promote self to admin';
end $$;
do $$ begin
  update public.products set stock_quantity = 999;
  if (select stock_quantity from public.products where slug = 'published-hoops') = 999 then
    raise exception 'FAILED: customer modified inventory';
  end if;
  raise notice 'ok - customer cannot modify inventory';
end $$;
do $$ begin
  perform public.adjust_store_inventory('10000000-0000-0000-0000-000000000001', 10, 'test');
  raise exception 'FAILED: customer adjusted inventory';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - customer cannot call adjust_store_inventory';
end $$;
-- Profile: may update own name, not email/phone.
update public.profiles set full_name = 'Alice A' where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.expect((select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'Alice A', 'customer updates own profile name');
do $$ begin
  update public.profiles set email = 'evil@example.com';
  raise exception 'FAILED: customer changed profile email';
exception when insufficient_privilege then raise notice 'ok - customer cannot change protected profile columns';
end $$;
update public.profiles set full_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000c';
-- Address insert for someone else must fail.
do $$ begin
  insert into public.addresses (user_id, full_name, phone, line1, city, state, postal_code)
  values ('00000000-0000-0000-0000-00000000000c', 'X', '9800000002', '1 Road', 'Chennai', 'Tamil Nadu', '600001');
  raise exception 'FAILED: customer inserted address for another user';
exception when insufficient_privilege then raise notice 'ok - customer cannot write other users addresses';
end $$;
-- Wishlist + cart on own account.
insert into public.wishlists (user_id) values ('00000000-0000-0000-0000-00000000000b');
insert into public.wishlist_items (wishlist_id, product_id)
  select id, '10000000-0000-0000-0000-000000000001' from public.wishlists;
select pg_temp.expect((select count(*) from public.wishlist_items) = 1, 'customer manages own wishlist');
do $$ begin
  insert into public.reviews (product_id, user_id, author_name, rating, body, status)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Alice', 5, 'Lovely piece indeed', 'approved');
  raise exception 'FAILED: customer self-approved review';
exception when insufficient_privilege then raise notice 'ok - customer cannot insert/approve reviews directly';
end $$;
reset role;
select pg_temp.expect((select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c') is distinct from 'Hacked', 'customer cannot update other profiles');

-- ---------------------------------------------------------------- customer bob
select test_login('authenticated', '00000000-0000-0000-0000-00000000000c', '{"phone":"919800000002"}');
select pg_temp.expect((select count(*) from public.addresses) = 0, 'other customer cannot see alice address');
select pg_temp.expect((select count(*) from public.wishlist_items) = 0, 'other customer cannot see alice wishlist');
select pg_temp.expect((select count(*) from public.store_orders where customer_name = 'Alice') = 0, 'other customer cannot see alice order');
reset role;

-- ---------------------------------------------------------------- admin
select test_login('authenticated', '00000000-0000-0000-0000-00000000000a');
select pg_temp.expect(public.is_store_admin(), 'owner is admin');
select pg_temp.expect((select count(*) from public.products) = 2, 'admin sees draft products');
select pg_temp.expect((select count(*) from public.store_orders) = 2, 'admin reads all orders');
update public.products set price_paise = 59900 where slug = 'published-hoops';
select pg_temp.expect((select price_paise from public.products where slug = 'published-hoops') = 59900, 'admin updates product price');
select pg_temp.expect((select count(*) from public.admin_audit_logs where entity_type = 'products' and action = 'update') = 1, 'admin product change is audit-logged');
insert into public.banners (title, image_url) values ('Festive edit', 'https://example.com/banner.jpg');
update public.content_pages set body = 'Owner approved text', is_published = true where slug = 'faq';
select pg_temp.expect(public.adjust_store_inventory('10000000-0000-0000-0000-000000000001', 2, 'Restock') = 7, 'admin adjusts inventory via RPC');
do $$ begin
  update public.store_orders set payment_status = 'paid';
  raise exception 'FAILED: admin browser session updated orders directly';
exception when insufficient_privilege then raise notice 'ok - order writes are server-only even for admins';
end $$;
reset role;

select test_login('anon');
select pg_temp.expect((select count(*) from public.content_pages) = 1, 'published page becomes public');
select pg_temp.expect((select count(*) from public.banners) = 1, 'active banner is public');
reset role;
