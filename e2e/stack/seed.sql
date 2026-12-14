-- Fixture catalogue for the end-to-end suite (local database only).
create role authenticator login noinherit;
grant anon, authenticated, service_role to authenticator;

insert into public.products (id, category_id, name, slug, short_description, description, price_paise, compare_at_price_paise, sku, stock_quantity, material, colour, occasion, dimensions, care_instructions, is_featured, is_active, is_new_arrival, sales_count)
select v.id::uuid, (select id from public.product_categories where slug = v.cat), v.name, v.slug, v.short, v.descr, v.price, v.compare, v.sku, v.stock, v.material, v.colour, v.occasion::text[], v.dim, 'Store dry.', v.featured, true, v.new_arrival, v.sales
from (values
  ('11111111-1111-4111-8111-111111111111', 'earrings', 'Lavender Bloom Drops', 'lavender-bloom-drops', 'Delicate floral drop earrings.', 'Hand-finished floral drops with a soft lavender glaze.', 89900, 119900, 'KC-E-001', 8, 'Gold-tone brass', 'Lavender', '{Daily wear,Festive}', '3.5 cm drop', true, true, 12),
  ('22222222-2222-4222-8222-222222222222', 'necklaces', 'Temple Lakshmi Necklace', 'temple-lakshmi-necklace', 'A traditional temple-style necklace.', 'Temple work necklace for festive occasions.', 349900, null, 'KC-N-001', 3, 'Antique gold plating', 'Gold', '{Festive,Bridal}', '42 cm', true, false, 30),
  ('33333333-3333-4333-8333-333333333333', 'rings', 'Solitaire Halo Ring', 'solitaire-halo-ring', 'Everyday sparkle.', 'Adjustable halo ring.', 129900, null, 'KC-R-001', 0, 'Sterling silver', 'Silver', '{Daily wear}', 'Adjustable', false, true, 2),
  ('44444444-4444-4444-8444-444444444444', 'bangles', 'Pearl Kada Pair', 'pearl-kada-pair', 'A pair of pearl-lined kadas.', 'Pearl kadas available in sizes.', 159900, null, 'KC-B-001', 0, 'Brass with pearls', 'Ivory', '{Festive}', null, false, true, 5)
) as v(id, cat, name, slug, short, descr, price, compare, sku, stock, material, colour, occasion, dim, featured, new_arrival, sales);

insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
select id, '/brand/IMG-20261119-WA0000.jpg.jpeg', name, 0, true from public.products;

-- Variants for the kada pair; the product stock follows the variant total.
insert into public.product_variants (product_id, name, sku, stock_quantity, sort_order) values
  ('44444444-4444-4444-8444-444444444444', 'Size 2.4', 'KC-B-001-24', 2, 0),
  ('44444444-4444-4444-8444-444444444444', 'Size 2.6', 'KC-B-001-26', 0, 1);

insert into public.product_collections (product_id, collection_id)
select '22222222-2222-4222-8222-222222222222', id from public.product_categories where slug = 'festive-collection';

insert into public.promo_codes (code, discount_type, discount_value, min_order_paise, is_active) values ('WELCOME10', 'percent', 10, 50000, true);

update public.site_settings set value = value || '{"flat_rate_paise": 9900, "free_shipping_threshold_paise": 300000, "configured_by_owner": true}'::jsonb where key = 'shipping';
update public.content_pages set body = E'## Delivery\n\nOrders are packed with care.\n\n- Tracked shipping\n- Updates by email', is_published = true where slug = 'shipping-policy';
