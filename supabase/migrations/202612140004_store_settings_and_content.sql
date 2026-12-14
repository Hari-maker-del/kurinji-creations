-- KURINJI CREATIONS — default settings, catalogue structure and policy page shells.
-- Inserts are "do nothing" on conflict, so values the owner has already
-- configured are never overwritten.
--
-- Business values (shipping fee, free-shipping threshold, tax treatment,
-- policy wording) are deliberately left for the owner to confirm. Policy pages
-- are created UNPUBLISHED; the storefront shows a neutral "being finalised"
-- notice until the owner reviews and publishes them from the admin dashboard.

insert into public.site_settings (key, value, is_public) values
  ('store', jsonb_build_object(
      'name', 'Kurinji Creations',
      'tagline', 'Little details. Lasting meaning.',
      'legal_name', null,
      'address', null,
      'gstin', null,
      'support_email', null,
      'support_phone', null,
      'whatsapp_number', '919345858353'
   ), true),
  ('social', jsonb_build_object(
      'instagram_url', 'https://www.instagram.com/kurinji_creations_/',
      'instagram_handle', 'kurinji_creations_',
      'facebook_url', null,
      'youtube_url', null,
      'gallery', '[]'::jsonb
   ), true),
  ('announcement', jsonb_build_object(
      'enabled', true,
      'messages', jsonb_build_array('Thoughtfully chosen · Beautifully yours', 'Secure payments with Razorpay')
   ), true),
  ('shipping', jsonb_build_object(
      'flat_rate_paise', 0,
      'free_shipping_threshold_paise', null,
      'estimate_text', 'Delivery timelines are confirmed after dispatch.',
      'serviceable_pin_prefixes', '[]'::jsonb,
      'configured_by_owner', false
   ), true),
  ('tax', jsonb_build_object(
      'prices_include_tax', null,
      'gst_rate_percent', null,
      'configured_by_owner', false
   ), true),
  ('orders', jsonb_build_object(
      'low_stock_threshold', 5,
      'admin_notification_email', null
   ), false)
on conflict (key) do nothing;

-- Catalogue structure from the brand brief. Existing categories with the same
-- name or slug are left untouched.
insert into public.product_categories (name, slug, kind, sort_order, is_active, show_on_home) values
  ('Earrings', 'earrings', 'category', 10, true, true),
  ('Necklaces', 'necklaces', 'category', 20, true, true),
  ('Rings', 'rings', 'category', 30, true, true),
  ('Bracelets', 'bracelets', 'category', 40, true, true),
  ('Bangles', 'bangles', 'category', 50, true, true),
  ('Pendants', 'pendants', 'category', 60, true, true),
  ('Jewellery Sets', 'jewellery-sets', 'category', 70, true, true),
  ('Traditional Jewellery', 'traditional-jewellery', 'collection', 110, true, true),
  ('Daily Wear', 'daily-wear', 'collection', 120, true, true),
  ('Festive Collection', 'festive-collection', 'collection', 130, true, true)
on conflict do nothing;

insert into public.content_pages (slug, title, body, is_published) values
  ('about', 'About Us', '', false),
  ('contact', 'Contact Us', '', false),
  ('privacy-policy', 'Privacy Policy', '', false),
  ('terms-and-conditions', 'Terms and Conditions', '', false),
  ('shipping-policy', 'Shipping Policy', '', false),
  ('return-refund-policy', 'Return and Refund Policy', '', false),
  ('cancellation-policy', 'Cancellation Policy', '', false),
  ('jewellery-care', 'Jewellery Care Guide', '', false),
  ('faq', 'Frequently Asked Questions', '', false)
on conflict (slug) do nothing;
