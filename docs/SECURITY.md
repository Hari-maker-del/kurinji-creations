# Security notes

## Secrets
- Server-only variables have no `NEXT_PUBLIC_` prefix and are read only in route handlers and `server-only` modules. They are `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_*`, `RESEND_API_KEY`, `WHATSAPP_*` and `RATE_LIMIT_SALT`.
- `.env*` files are git-ignored. `.env.example` lists names only.
- Logs never include passwords, card data, signatures or secrets. Catalogue read failures log only the status code, error code and table path.

## Authorisation
- Every table has row-level security enabled. The policies are tested in `supabase/tests/10_rls_policies.sql`; run `npm run test:db`.
- Admin rights come only from `public.store_admins`, checked by `public.is_store_admin()`. Users cannot insert themselves; the RLS tests cover this. Editable user metadata is never trusted.
- Admin API routes check the caller server-side (`requireAdmin`) before using the service-role client.
- Customers can read only their own orders, addresses, wishlist and loyalty data. Guest order tracking requires both the order number and the matching email or phone (`track_store_order`), and is rate-limited.

## Payments
- Prices, discounts and shipping are always recalculated on the server; client amounts are ignored.
- A payment is accepted only after HMAC verification **and** a server-side fetch from Razorpay showing `captured` with the matching order and amount.
- Order confirmation is idempotent: payment ids are unique, and the confirmation function locks the order. Webhook events are de-duplicated by event id.
- Refunds are admin-only and cannot exceed the amount still refundable.
- The test-only `RAZORPAY_API_BASE` override is ignored for live keys.

## Input handling
- All API input is validated (UUIDs, Indian mobile numbers and PIN codes, email, text length, control characters).
- Owner-written page text is rendered through `RichText`, a safe Markdown subset. Raw HTML is never rendered, and only `https:`, `mailto:`, `tel:` and same-site links are allowed.
- Uploads are restricted to JPEG, PNG and WebP up to 5 MB. Customer reference uploads go to a private bucket and use signed URLs.
- Public POST endpoints are rate-limited per hashed IP and check that requests come from the same origin.

## Headers
- HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and a CSP with `frame-ancestors 'none'`, `object-src 'none'` and `base-uri 'self'`.
- `/admin` is `no-store` and `noindex`.

## Known gaps
- The CSP has no `script-src` / `connect-src` policy yet. Adding one needs nonce support and verification against live Razorpay Checkout.
- There is no third-party analytics or tracking. Adding any requires a privacy-policy update and consent handling.
