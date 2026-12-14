-- Order lifecycle, payment confirmation, inventory, coupons, loyalty, refunds.
-- Runs as service_role (what the server routes use).
\set ON_ERROR_STOP 1
reset role;

create or replace function pg_temp.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
  raise notice 'ok - %', label;
end $$;

insert into public.products (id, name, slug, price_paise, stock_quantity, is_active) values
  ('30000000-0000-0000-0000-000000000001', 'Lotus Studs', 'lotus-studs', 100000, 3, true),
  ('30000000-0000-0000-0000-000000000002', 'Temple Bangle', 'temple-bangle', 250000, 0, true);
insert into public.product_variants (id, product_id, name, stock_quantity) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Size 2.4', 2);
insert into public.promo_codes (code, discount_type, discount_value, usage_limit) values ('WELCOME10', 'percent', 10, 1);
insert into public.store_loyalty_accounts (id, phone, customer_name, points_balance, lifetime_points, referral_code)
values ('40000000-0000-0000-0000-000000000001', '919811111111', 'Referrer', 0, 0, 'KCFRIEND1');

-- Order A: 2 x studs with coupon + referral, by a brand-new customer.
insert into public.store_orders (id, customer_name, phone, email, items, subtotal_paise, coupon_code, discount_paise,
                                 shipping_paise, referral_code, referrer_account_id, razorpay_order_id)
values ('50000000-0000-0000-0000-000000000001', 'Meena', '+91 98222 22222', 'meena@example.com',
        '[{"product_id":"30000000-0000-0000-0000-000000000001","name":"Lotus Studs","quantity":2,"unit_price_paise":100000}]',
        200000, 'WELCOME10', 20000, 5000, 'KCFRIEND1', '40000000-0000-0000-0000-000000000001', 'order_A');

select test_login('service_role');
select pg_temp.expect((select payable_paise from public.store_orders where id = '50000000-0000-0000-0000-000000000001') = 185000,
  'payable = subtotal - discount + shipping');
select pg_temp.expect(public.confirm_paid_order_and_decrement_stock('50000000-0000-0000-0000-000000000001', 'pay_A', 'sig'), 'confirm paid order');
select pg_temp.expect((select stock_quantity from public.products where slug = 'lotus-studs') = 1, 'stock decremented once');
select pg_temp.expect((select sales_count from public.products where slug = 'lotus-studs') = 2, 'sales count incremented');
select pg_temp.expect((select payment_status || '/' || status from public.store_orders where id = '50000000-0000-0000-0000-000000000001') = 'paid/confirmed', 'order paid and confirmed');
select pg_temp.expect((select usage_count from public.promo_codes where code = 'WELCOME10') = 1, 'coupon usage claimed');
select pg_temp.expect((select count(*) from public.store_inventory_logs where order_id = '50000000-0000-0000-0000-000000000001' and event_type = 'sale') = 1, 'inventory sale logged (restored behaviour)');
select pg_temp.expect((select points_balance from public.store_loyalty_accounts where phone = '919822222222') = 18 + 50, 'loyalty points + referral bonus earned by new customer');
select pg_temp.expect((select points_balance from public.store_loyalty_accounts where id = '40000000-0000-0000-0000-000000000001') = 100, 'referrer rewarded (fixed inverted condition)');

-- Idempotency: browser callback + webhook both confirm.
select pg_temp.expect(public.confirm_paid_order_and_decrement_stock('50000000-0000-0000-0000-000000000001', 'pay_A', null), 'second confirmation returns true');
select pg_temp.expect((select stock_quantity from public.products where slug = 'lotus-studs') = 1, 'duplicate confirmation does not decrement stock again');
select pg_temp.expect((select count(*) from public.store_loyalty_ledger where order_id = '50000000-0000-0000-0000-000000000001') = 3, 'no duplicate loyalty entries');

-- Order B: coupon already exhausted -> confirmation fails atomically.
reset role;
insert into public.store_orders (id, customer_name, phone, items, subtotal_paise, coupon_code, discount_paise, razorpay_order_id)
values ('50000000-0000-0000-0000-000000000002', 'Ravi', '9833333333',
        '[{"product_id":"30000000-0000-0000-0000-000000000001","name":"Lotus Studs","quantity":1,"unit_price_paise":100000}]',
        100000, 'WELCOME10', 10000, 'order_B');
select test_login('service_role');
do $$ begin
  perform public.confirm_paid_order_and_decrement_stock('50000000-0000-0000-0000-000000000002', 'pay_B', null);
  raise exception 'FAILED: exhausted coupon accepted';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - exhausted coupon rejects confirmation';
end $$;
select pg_temp.expect((select stock_quantity from public.products where slug = 'lotus-studs') = 1, 'failed confirmation rolled back stock');
select pg_temp.expect((select payment_status from public.store_orders where id = '50000000-0000-0000-0000-000000000002') = 'pending', 'failed confirmation left order pending');
select pg_temp.expect(public.mark_store_order_payment_failed('50000000-0000-0000-0000-000000000002'), 'mark payment failed');
select pg_temp.expect((select payment_status from public.store_orders where id = '50000000-0000-0000-0000-000000000002') = 'failed', 'order marked failed');

-- Order C: insufficient stock rolls back.
reset role;
insert into public.store_orders (id, customer_name, phone, items, subtotal_paise, razorpay_order_id)
values ('50000000-0000-0000-0000-000000000003', 'Kavya', '9844444444',
        '[{"product_id":"30000000-0000-0000-0000-000000000001","name":"Lotus Studs","quantity":5,"unit_price_paise":100000}]',
        500000, 'order_C');
select test_login('service_role');
do $$ begin
  perform public.confirm_paid_order_and_decrement_stock('50000000-0000-0000-0000-000000000003', 'pay_C', null);
  raise exception 'FAILED: oversold';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - overselling prevented';
end $$;
select pg_temp.expect((select stock_quantity from public.products where slug = 'lotus-studs') = 1, 'stock unchanged after failed oversell');

-- Order D: variant stock.
reset role;
insert into public.store_orders (id, customer_name, phone, items, subtotal_paise, razorpay_order_id)
values ('50000000-0000-0000-0000-000000000004', 'Divya', '9855555555',
        '[{"product_id":"30000000-0000-0000-0000-000000000002","variant_id":"31000000-0000-0000-0000-000000000001","name":"Temple Bangle","quantity":2,"unit_price_paise":250000}]',
        500000, 'order_D');
select test_login('service_role');
select pg_temp.expect(public.confirm_paid_order_and_decrement_stock('50000000-0000-0000-0000-000000000004', 'pay_D', null), 'variant order confirmed');
select pg_temp.expect((select stock_quantity from public.product_variants where id = '31000000-0000-0000-0000-000000000001') = 0, 'variant stock decremented');
select pg_temp.expect((select stock_quantity from public.products where slug = 'temple-bangle') = 0, 'product stock mirrors variant total');

-- Cancellation restocks.
select pg_temp.expect(public.cancel_store_order('50000000-0000-0000-0000-000000000004', 'Customer request', null), 'paid order cancelled');
select pg_temp.expect((select stock_quantity from public.product_variants where id = '31000000-0000-0000-0000-000000000001') = 2, 'cancellation restocked variant');
select pg_temp.expect((select stock_quantity from public.products where slug = 'temple-bangle') = 2, 'product stock follows variant restock');
select pg_temp.expect(public.cancel_store_order('50000000-0000-0000-0000-000000000004', 'again', null), 'cancel is idempotent');
select pg_temp.expect((select stock_quantity from public.product_variants where id = '31000000-0000-0000-0000-000000000001') = 2, 'second cancel does not restock twice');

-- Shipped orders cannot be cancelled.
reset role;
update public.store_orders set status = 'shipped' where id = '50000000-0000-0000-0000-000000000001';
select test_login('service_role');
do $$ begin
  perform public.cancel_store_order('50000000-0000-0000-0000-000000000001', 'late', null);
  raise exception 'FAILED: shipped order cancelled';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - shipped order cannot be cancelled';
end $$;

-- Refunds (order A paid 185000).
do $$ begin
  perform public.begin_store_refund('50000000-0000-0000-0000-000000000001', 185001, 'too much', null);
  raise exception 'FAILED: over-refund allowed';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - refund larger than payment rejected';
end $$;
select pg_temp.expect(public.complete_store_refund(
  public.begin_store_refund('50000000-0000-0000-0000-000000000001', 50000, 'partial', null), 'rfnd_1', 'processed'), 'partial refund recorded');
select pg_temp.expect((select payment_status || '/' || refunded_paise from public.store_orders where id = '50000000-0000-0000-0000-000000000001') = 'partially_refunded/50000', 'order partially refunded');
do $$ begin
  perform public.begin_store_refund('50000000-0000-0000-0000-000000000001', 135001, 'rest+1', null);
  raise exception 'FAILED: cumulative over-refund allowed';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - cumulative refunds capped at amount paid';
end $$;
select pg_temp.expect(public.complete_store_refund(
  public.begin_store_refund('50000000-0000-0000-0000-000000000001', 135000, 'rest', null), 'rfnd_2', 'processed'), 'remaining refund recorded');
select pg_temp.expect((select payment_status from public.store_orders where id = '50000000-0000-0000-0000-000000000001') = 'refunded', 'order fully refunded');
do $$ begin
  perform public.begin_store_refund('50000000-0000-0000-0000-000000000002', 100, 'unpaid', null);
  raise exception 'FAILED: refund of unpaid order';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - unpaid orders cannot be refunded';
end $$;

-- Loyalty point reservation and release.
reset role;
update public.store_loyalty_accounts set points_balance = 1000 where id = '40000000-0000-0000-0000-000000000001';
insert into public.store_orders (id, customer_name, phone, items, subtotal_paise, razorpay_order_id)
values ('50000000-0000-0000-0000-000000000005', 'Referrer', '919811111111',
        '[{"product_id":"30000000-0000-0000-0000-000000000001","name":"Lotus Studs","quantity":1,"unit_price_paise":100000}]',
        100000, 'order_E');
select test_login('service_role');
select pg_temp.expect((select points_redeemed from public.reserve_store_loyalty_points('50000000-0000-0000-0000-000000000005', '919811111111', 5000)) = 1000,
  'reservation capped at available balance');
reset role;
select pg_temp.expect((select payable_paise from public.store_orders where id = '50000000-0000-0000-0000-000000000005') = 90000, 'loyalty discount reflected in payable');
select test_login('service_role');
select pg_temp.expect(public.release_store_loyalty_redemption('50000000-0000-0000-0000-000000000005', 'order_E'), 'reservation released');
select pg_temp.expect((select points_balance from public.store_loyalty_accounts where id = '40000000-0000-0000-0000-000000000001') = 1000, 'released points returned');

-- Guest tracking and rate limiting.
select pg_temp.expect((select count(*) from public.track_store_order((select order_number from public.store_orders where id = '50000000-0000-0000-0000-000000000001'), '98222 22222')) = 1, 'track order by phone');
select pg_temp.expect((select count(*) from public.track_store_order((select order_number from public.store_orders where id = '50000000-0000-0000-0000-000000000001'), 'MEENA@example.com')) = 1, 'track order by email (case-insensitive)');
select pg_temp.expect((select count(*) from public.track_store_order((select order_number from public.store_orders where id = '50000000-0000-0000-0000-000000000001'), '9800000000')) = 0, 'tracking rejects wrong contact');
select pg_temp.expect(public.check_rate_limit('test:key', 2, 60) and public.check_rate_limit('test:key', 2, 60), 'rate limit allows within window');
select pg_temp.expect(not public.check_rate_limit('test:key', 2, 60), 'rate limit blocks over limit');
reset role;
