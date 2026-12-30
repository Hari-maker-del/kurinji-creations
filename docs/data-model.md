# Data model

Generated from the migrated database. Every table has row level security. Money is stored in paise as whole numbers.

```mermaid
erDiagram
  ad_campaigns ||--o{ ad_clicks : "campaign_id"
  auth_users ||--o{ addresses : "user_id"
  auth_users ||--o{ cart_items : "user_id"
  auth_users ||--o{ notification_preferences : "user_id"
  auth_users ||--o{ notifications : "user_id"
  auth_users ||--o{ product_questions : "user_id"
  auth_users ||--o{ product_reviews : "user_id"
  auth_users ||--o{ return_requests : "user_id"
  auth_users ||--o{ review_votes : "user_id"
  auth_users ||--o{ sellers : "owner_user_id"
  auth_users ||--o{ staff_members : "added_by"
  auth_users ||--o{ staff_members : "user_id"
  auth_users ||--o{ stock_alerts : "user_id"
  auth_users ||--o{ store_admins : "user_id"
  auth_users ||--o{ store_orders : "user_id"
  auth_users ||--o{ support_tickets : "assigned_to"
  auth_users ||--o{ support_tickets : "user_id"
  auth_users ||--o{ ticket_messages : "author_id"
  auth_users ||--o{ wishlists : "user_id"
  brands ||--o{ products : "brand_id"
  product_categories ||--o{ home_sections : "category_id"
  product_categories ||--o{ product_categories : "parent_id"
  product_categories ||--o{ product_category_links : "category_id"
  product_categories ||--o{ products : "category_id"
  product_reviews ||--o{ review_votes : "review_id"
  product_variants ||--o{ cart_items : "variant_id"
  product_variants ||--o{ store_inventory_logs : "variant_id"
  product_variants ||--o{ store_order_items : "variant_id"
  products ||--o{ ad_campaigns : "product_id"
  products ||--o{ cart_items : "product_id"
  products ||--o{ product_category_links : "product_id"
  products ||--o{ product_images : "product_id"
  products ||--o{ product_questions : "product_id"
  products ||--o{ product_reviews : "product_id"
  products ||--o{ product_variants : "product_id"
  products ||--o{ stock_alerts : "product_id"
  products ||--o{ store_inventory_logs : "product_id"
  products ||--o{ store_order_items : "product_id"
  products ||--o{ wishlist_items : "product_id"
  promo_codes ||--o{ store_promo_redemptions : "promo_code"
  sellers ||--o{ ad_campaigns : "seller_id"
  sellers ||--o{ products : "seller_id"
  sellers ||--o{ promo_codes : "seller_id"
  sellers ||--o{ return_requests : "seller_id"
  sellers ||--o{ seller_documents : "seller_id"
  sellers ||--o{ seller_ledger : "seller_id"
  sellers ||--o{ seller_private : "seller_id"
  sellers ||--o{ settlements : "seller_id"
  sellers ||--o{ shipments : "seller_id"
  sellers ||--o{ store_order_items : "seller_id"
  sellers ||--o{ warehouses : "seller_id"
  settlements ||--o{ seller_ledger : "settlement_id"
  shipments ||--o{ shipment_items : "shipment_id"
  store_loyalty_accounts ||--o{ store_loyalty_ledger : "account_id"
  store_loyalty_accounts ||--o{ store_orders : "referrer_account_id"
  store_loyalty_accounts ||--o{ store_referrals : "referred_account_id"
  store_loyalty_accounts ||--o{ store_referrals : "referrer_account_id"
  store_order_items ||--o{ order_events : "item_id"
  store_order_items ||--o{ product_reviews : "item_id"
  store_order_items ||--o{ refunds : "item_id"
  store_order_items ||--o{ return_requests : "item_id"
  store_order_items ||--o{ seller_ledger : "item_id"
  store_order_items ||--o{ shipment_items : "item_id"
  store_orders ||--o{ order_events : "order_id"
  store_orders ||--o{ payment_transactions : "order_id"
  store_orders ||--o{ refunds : "order_id"
  store_orders ||--o{ shipments : "order_id"
  store_orders ||--o{ store_inventory_logs : "order_id"
  store_orders ||--o{ store_loyalty_ledger : "order_id"
  store_orders ||--o{ store_loyalty_redemptions : "order_id"
  store_orders ||--o{ store_notification_events : "order_id"
  store_orders ||--o{ store_order_items : "order_id"
  store_orders ||--o{ store_promo_redemptions : "order_id"
  store_orders ||--o{ store_referrals : "qualifying_order_id"
  store_orders ||--o{ store_stock_adjustments : "order_id"
  store_orders ||--o{ support_tickets : "order_id"
  support_tickets ||--o{ ticket_messages : "ticket_id"
  warehouses ||--o{ shipments : "warehouse_id"
  wishlists ||--o{ wishlist_items : "wishlist_id"
```

## Tables

| Table | Columns |
| --- | --- |
| ad_campaigns | id, seller_id, product_id, budget_paise, cost_per_click_paise, spent_paise, status, starts_at, ends_at, impressions, clicks, created_at |
| ad_clicks | campaign_id, visitor, day |
| addresses | id, user_id, label, name, phone, line1, line2, city, state, pincode, is_default, created_at |
| audit_logs | id, actor_id, action, entity, entity_id, detail, created_at |
| brands | id, name, slug, is_active, created_at |
| cart_items | user_id, product_id, variant_id, quantity, saved_for_later, updated_at |
| home_banners | id, title, body, image_url, cta_label, href, sort_order, is_active, starts_at, ends_at, created_at |
| home_sections | id, title, kind, category_id, product_ids, sort_order, is_active |
| newsletter_subscribers | email, created_at, unsubscribed_at |
| notification_preferences | user_id, email_orders, email_offers, price_drops, back_in_stock, updated_at |
| notifications | id, user_id, title, body, href, read_at, created_at |
| order_events | id, order_id, item_id, status, note, actor_id, created_at |
| order_status_transitions | from_status, to_status |
| payment_transactions | id, order_id, provider, kind, provider_ref, amount_paise, detail, created_at |
| product_categories | id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at, parent_id |
| product_category_links | product_id, category_id |
| product_images | id, product_id, image_url, alt_text, sort_order, is_primary, created_at |
| product_questions | id, product_id, user_id, question, answer, answered_at, is_hidden, created_at |
| product_reviews | id, product_id, user_id, item_id, author, rating, title, body, photos, status, seller_reply, helpful_count, report_count, created_at |
| product_variants | id, product_id, colour, size, sku, price_paise, stock_quantity, is_active, sort_order |
| products | id, category_id, name, slug, short_description, description, price_paise, compare_at_price_paise, sku, stock_quantity, material, care_instructions, is_featured, is_active, created_at, updated_at, allows_customization, customization_notes, seller_id, brand_id, approval_status, review_note, audience, colour, size, dimensions, weight_grams, warranty, return_days, cod_allowed, specs, tags, video_url, sale_price_paise, sale_starts_at, sale_ends_at, low_stock_threshold, gst_bps, hsn_code, sold_count, view_count, rating_avg, rating_count, search |
| promo_codes | id, code, discount_type, discount_value, min_order_paise, max_discount_paise, usage_limit, usage_count, starts_at, ends_at, is_active, created_at, updated_at, scope, scope_id, first_order_only, per_customer_limit, funded_by, seller_id, description, is_public |
| rate_limits | key, count, resets_at |
| refunds | id, order_id, item_id, amount_paise, reason, status, provider_ref, error, created_at, processed_at |
| return_requests | id, item_id, user_id, seller_id, kind, reason, details, photos, status, note, created_at, updated_at |
| review_votes | review_id, user_id, kind, reason, created_at |
| role_permissions | role, permission |
| search_log | id, term, results, created_at |
| search_synonyms | term, means |
| seller_documents | id, seller_id, kind, path, created_at |
| seller_ledger | id, seller_id, item_id, settlement_id, kind, amount_paise, available_at, created_at |
| seller_private | seller_id, contact_name, phone, email, gstin, pan, bank_holder, bank_account, bank_ifsc, address, pincode, agreement_accepted_at, updated_at |
| sellers | id, owner_user_id, is_house, business_name, slug, about, status, review_note, commission_bps, rating_avg, rating_count, created_at, approved_at |
| serviceable_pincodes | prefix, min_days, max_days, cod, express, is_active |
| settlements | id, seller_id, amount_paise, reference, paid_by, paid_at |
| shipment_items | shipment_id, item_id |
| shipments | id, order_id, seller_id, warehouse_id, provider, courier, tracking_number, tracking_url, status, delivery_attempts, proof_note, created_at, updated_at |
| staff_members | user_id, role, added_by, created_at |
| stock_alerts | user_id, product_id, created_at |
| store_admins | user_id, created_at |
| site_pages | slug, title, summary, body, is_published, updated_at |
| site_faqs | id, topic, question, answer, sort_order, is_active |
| order_notes | id, order_id, author_id, author_name, body, created_at |
| store_inventory_logs | id, product_id, product_name, adjustment, previous_stock, new_stock, reason, changed_by, created_at, event_type, order_id, variant_id |
| store_loyalty_accounts | id, phone, customer_name, email, points_balance, lifetime_points, tier, created_at, updated_at, referral_code |
| store_loyalty_ledger | id, account_id, order_id, points, event_type, description, created_at |
| store_loyalty_redemptions | id, order_id, account_id, points, discount_paise, status, created_at, updated_at |
| store_notification_events | id, order_id, event_type, recipient_email, delivery_status, provider_message_id, error_message, created_at, sent_at |
| store_order_items | id, order_id, seller_id, product_id, variant_id, name, variant_title, image_url, unit_price_paise, mrp_paise, quantity, discount_paise, net_paise, commission_bps, gst_bps, hsn_code, return_days, status, delivered_at, updated_at |
| store_orders | id, order_number, customer_name, phone, email, address, customer_note, items, subtotal_paise, status, payment_status, razorpay_order_id, razorpay_payment_id, razorpay_signature, created_at, updated_at, loyalty_points_redeemed, loyalty_discount_paise, loyalty_redemption_status, coupon_code, discount_paise, referral_code, referrer_account_id, user_id, payment_method, shipping_address, delivery_option, shipping_paise, cod_fee_paise, gift_wrap_paise, gift_message, total_paise, estimate_min, estimate_max, stock_held, hold_expires_at, idempotency_key, access_token |
| store_promo_redemptions | order_id, promo_code, redeemed_at |
| store_referrals | id, referrer_account_id, referred_account_id, qualifying_order_id, referral_code, referrer_points, referred_points, created_at |
| store_settings | key, value, updated_at |
| store_stock_adjustments | order_id, payment_id, processed_at |
| support_tickets | id, ticket_number, user_id, order_id, topic, subject, status, priority, assigned_to, created_at, updated_at |
| ticket_messages | id, ticket_id, author_id, from_staff, body, created_at |
| warehouses | id, seller_id, name, address, pincode, phone, is_active, created_at |
| wishlist_items | wishlist_id, product_id, price_when_added, created_at |
| wishlists | id, user_id, name, is_shared, share_token, created_at |

## Order item states

The database refuses any change that is not in this list.

- confirmed → cancelled
- confirmed → packed
- confirmed → processing
- delivered → return_requested
- out_for_delivery → delivered
- out_for_delivery → shipped
- packed → cancelled
- packed → ready_for_dispatch
- packed → shipped
- pending → cancelled
- pending → confirmed
- processing → cancelled
- processing → packed
- ready_for_dispatch → cancelled
- ready_for_dispatch → shipped
- refund_processing → refunded
- return_approved → return_picked_up
- return_picked_up → returned
- return_requested → delivered
- return_requested → return_approved
- returned → refund_processing
- returned → replaced
- shipped → delivered
- shipped → out_for_delivery
