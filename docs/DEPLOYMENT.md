# Deployment (Vercel + Supabase)

Do not deploy to production without the business owner's approval.

## 1. Supabase
1. The project `jubopzqecnbmjtfzngph` is currently **paused**. Restore it from the Supabase dashboard.
2. Take a backup (Database → Backups) before changing anything.
3. Apply the migrations in `supabase/migrations/` in filename order, on a **branch or staging project first**:
   `supabase link --project-ref <ref>` then `supabase db push`
   The `202612140001`–`0004` migrations add tables, functions and RLS. They are additive and do not delete data.
4. Run the database tests against a local copy (`npm run test:db`). Then check Supabase's Security and Performance Advisors.
5. Authentication:
   - Enable email confirmations.
   - Set the Site URL and redirect URLs to `https://<domain>/auth/callback`.
   - Configure SMTP (e.g. Resend) for auth emails.
6. Add the owner's account to `public.store_admins` using SQL in the dashboard. This cannot be done from the app, by design.

## 2. Vercel
1. Set the environment variables from `.env.example` separately for **Production** and **Preview/Development**. Use Razorpay test keys everywhere except an approved Production.
2. Node.js 22, framework preset Next.js; the build command is `npm run build`.
3. Deploy a Preview, then run the Razorpay test-mode checklist in `docs/razorpay-setup.md`.
4. Set up the Razorpay webhook to point at the deployed domain.
5. Point the custom domain, then update `NEXT_PUBLIC_SITE_URL` and Supabase redirect URLs.

## 3. Content the owner must provide/approve
- Products, photos, prices and stock (admin → Products).
- Shipping fee and free-shipping threshold (admin → Settings). Shipping is charged as ₹0 until these are configured.
- GST treatment and GSTIN (admin → Settings → Tax). Invoices show tax lines only once these are set.
- Policy pages (admin → Pages). Each must be approved before it is published; unpublished pages show "being finalised".
- Hero banners and the announcement bar (admin → Storefront).
- WhatsApp message templates named `kc_<event>` approved in Meta WhatsApp Manager, where `<event>` is one of: order_received, payment_confirmed, order_confirmed, order_processing, order_shipped, order_out_for_delivery, order_delivered, order_cancelled, order_returned, refund_processed. Each takes 3 body parameters: name, order number, detail.
- A verified sender domain in Resend.

## 4. Checks before every release
```bash
npm run lint && npx tsc --noEmit && npm test && npm run test:db && npm run build && npm run test:e2e
```
`test:db` and `test:e2e` need a local PostgreSQL 16 (port 54329, socket `/tmp`), plus the PostgREST 12 binary for e2e (`POSTGREST_BIN`). See `e2e/stack/`.
