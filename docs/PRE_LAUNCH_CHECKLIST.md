# Pre-launch verification — Kurinji Creations

Prepared 14 Dec 2026 on branch `claude/kurinji-creations-ecommerce-363w2m` (HEAD `843a989`).

Nothing in this phase was deployed, migrated or switched on. External services were checked read-only. **No live integration test with Supabase, Razorpay, Resend or WhatsApp has been run.** Every such item below is marked *not yet verified*.

Status key: ✅ verified · ⚠️ needs action · ❌ blocker · ⏳ not yet verified (needs credentials or live service)

---

## 0. Release blockers (summary)

| # | Item | Severity |
|---|---|---|
| B1 | Supabase production project is **paused** (status `INACTIVE`). The production site cannot read data. | ❌ Blocker |
| B2 | Vercel Production has only the 2 public Supabase variables. The service-role, Razorpay, Resend and other variables are **missing**, so checkout returns 503. | ❌ Blocker |
| B3 | **Merging this PR into `main` deploys to production immediately** (Vercel's production branch is `main`). The new code needs the new migrations, and the old code on `main` breaks under them (see §3.4). Migrations and the merge must happen back to back. | ❌ Process blocker |
| B4 | Oversold last-piece payments get stuck (finding **H1**). This needs a fix or an owner decision before live payments. | ⚠️ High |
| B5 | Razorpay Test Mode has not been run against real Razorpay. | ⏳ |

---

## 1. Git and release verification (Task 1)

| Check | Result |
|---|---|
| Current branch | ✅ `claude/kurinji-creations-ecommerce-363w2m` |
| All commits pushed | ✅ local HEAD = `origin/claude/kurinji-creations-ecommerce-363w2m` = `843a989` |
| Uncommitted changes | ✅ none (except this report, committed with it) |
| Remote | ✅ `github.com/Hari-maker-del/kurinji-creations` |
| Target production branch | ✅ `main` (repo default; Vercel production deployment `dpl_FaSg…` is built from `main` @ `167a569` = current `origin/main`) |
| Divergence | ✅ `main` is an ancestor of the branch, so the merge is a fast-forward with no conflicts. 7 commits, 164 files, +19,817 / −1,727. |
| Preview builds | ✅ Vercel built every branch commit successfully (latest preview `dpl_7P14…` READY). The previews have no server secrets. |
| Secrets in Git history | ✅ Scanned all history for Razorpay, Supabase-secret, Resend and Meta token patterns and committed `.env` files: none found. |
| Repository visibility | ⚠️ **Public.** No secrets are present, but the business may prefer a private repository. |
| Branch protection on `main` | ⚠️ **None.** Recommend requiring a PR review and passing checks before merge, because a push to `main` is a production deploy. |
| CI | ⚠️ No GitHub Actions. Lint, typecheck, unit, DB and e2e tests only run locally today. |
| Pull request | Summary prepared in `docs/PULL_REQUEST.md`. **Not created and not merged.** |

---

## 2. Verified completed features

Verified means checked by automated tests on the local stack (real migrations on PostgreSQL 16 + PostgREST 12, mock Razorpay API), or by build and type checks.

| Feature | How verified |
|---|---|
| Catalogue listing, category/collection, filters, search results, product page, variants, sold-out state | e2e (mobile, tablet, desktop) |
| Wishlist (guest), bag persistence, coupon application, server price recalculation | e2e plus unit tests |
| Checkout validation (Indian mobile, PIN, state), multi-step flow | e2e plus unit tests |
| Payment verification (signature, then server fetch, then captured, amount match), stock decrement, bag cleared | e2e against the mock |
| Webhook signature check, replay de-duplication, no double stock decrement | e2e against the mock |
| Cancelled payment keeps stock and releases the coupon | e2e |
| Guest order tracking (order number plus email) | e2e |
| Policy pages publish gate ("being finalised" until approved) | e2e |
| RLS on every table, no self-promotion to admin, browsers cannot write orders | 39 DB assertions |
| Order lifecycle, refunds cannot exceed the amount paid, idempotent confirmation, cancellation restock, rate limiting | 44 DB assertions |
| Production build, lint (0 errors), strict TypeScript | ✅ |

**Implemented but not covered by automated tests:**
- admin UI flows
- email/password sign-up, verification and password reset against real Supabase Auth
- Google and phone-OTP sign-in
- email and WhatsApp delivery
- invoice printing
- image uploads to real Storage

---

## 3. Migration review (Task 2)

The migrations that are new in this release are `202612140001`–`202612140004`. The branch also adds `202611170000_baseline_store_core.sql`, a reconstruction of objects that production created outside version control. That file is fully idempotent (`if not exists` and guarded blocks) and should be a no-op on production. Verify this in pre-flight step P3.

### 3.1 `202612140001_unify_admin_authorization.sql`

| Object | Change | Purpose |
|---|---|---|
| `is_store_admin()` | create/replace; `security definer`, `search_path=''` | Single admin check: does a `store_admins` row exist for `auth.uid()`? |
| Policies on `store_admins`, `store_orders`, `product_categories`, `products`, `product_images`, `promo_codes` | **drops every existing policy** on these 6 tables, then recreates them | Removes the old `app_metadata.store_role` checks, so there is one source of truth |
| `store_admins` | revoke all from anon and authenticated; grant select to authenticated; policy: read own row only | Nobody can insert themselves as admin |
| Catalogue tables | public reads active rows; admin insert/update/delete | — |
| `promo_codes` | admin-only (all ops); anon revoked | Coupon codes are no longer readable from the browser |
| `store_orders` | revoke insert/update/delete from browsers; admin select policy | Orders are written only by server routes |
| `storage.objects` (`product-images`, `site-media`) | public read; admin write | — |
| bucket `site-media` | insert (public, 5 MB, jpeg/png/webp); `on conflict do nothing` | Banner images |
| Policies on `store_inventory_logs`, `store_loyalty_accounts`, `store_loyalty_ledger`, `store_referrals` | replaced with the admin helper; browser writes revoked | — |

### 3.2 `202612140002_commerce_schema.sql`

**Extension:** `pg_trgm` in schema `extensions`.

**New columns (all nullable or with defaults; no data rewritten except where noted):**
- `product_categories`: `kind` (default `'category'`, check category/collection), `show_on_home`, `seo_title`, `seo_description`.
- `products`: `colour`, `occasion text[]`, `dimensions`, `weight_grams`, `is_new_arrival`, `sales_count`, `seo_title`, `seo_description`, `archived_at`. Also `search_vector`, a **stored generated column, so the table is rewritten** under a brief exclusive lock.
- `store_orders`:
  - `user_id`, `shipping_paise`, `shipping_address`, `shipping_method`
  - `tracking_carrier`, `tracking_number`, `tracking_url`
  - `shipped_at`, `delivered_at`, `cancelled_at`, `cancellation_reason`
  - `refunded_paise`, `checkout_token`, `source` (default `'checkout'`), `whatsapp_opt_in`
  - `payable_paise`: a **stored generated column, so the table is rewritten**
- `store_inventory_logs.variant_id`, `store_stock_adjustments.restocked_at`.
- `store_notification_events.channel` (default `'email'`) and `recipient_phone`.

**New tables:** each has RLS enabled.

| Table | Purpose | Access |
|---|---|---|
| `product_collections` | Product ↔ collection (many-to-many) | Public read for active products; admin write |
| `product_variants` | Size/colour options with own price and stock | Public read for active variants; admin write |
| `profiles` | Name, phone, email, marketing opt-in | Owner reads own; owner updates only `full_name`, `marketing_opt_in`; admin reads |
| `addresses` | Saved Indian addresses (validated PIN/phone) | Owner only |
| `carts`, `cart_items` | Server-side carts (reserved for future sync) | Owner only |
| `wishlists`, `wishlist_items` | Account wishlist | Owner only |
| `order_items` | Normalised order lines | Owner or admin read; no browser writes |
| `payments` | Every Razorpay payment attempt (`razorpay_payment_id` unique) | Admin read; server writes |
| `refunds` | Refund requests and results | Admin read; server writes |
| `razorpay_webhook_events` | Webhook replay protection (event id PK) | Server only |
| `reviews` | Ratings and reviews; moderation status | Public reads approved; admin moderates; submitted via server |
| `banners` | Hero/promo banners with schedule; links must be `/` or `https://` | Public reads live ones; admin write |
| `newsletter_subscribers` | Email plus consent time | Server only |
| `site_settings` | Store, social, shipping, tax and order settings | Public reads `is_public`; admin write |
| `content_pages` | Policy and info pages with approval fields | Public reads published; admin write |
| `admin_audit_logs` | Admin activity history | Admin read; no browser writes |
| `rate_limits` | Rate-limit counters | Server only |

**Indexes:**
- products: full-text GIN, trigram GIN on name, active+price, active+sales_count, occasion GIN
- collections, variants and addresses: one index each
- addresses: one default address per user (unique partial)
- store_orders: unique `checkout_token` (partial), user+created, status+created, payment_status+created
- order_items: two indexes
- payments, refunds: one each
- reviews: product+status
- newsletter: unique on lower(email)
- audit log: two indexes

**Triggers:**
- `set_updated_at` on every new table and on `store_orders`
- **`on_auth_user_created` on `auth.users`** creates a profile row (drops and replaces any trigger of the same name)

**Constraint changes (risk):**
- **Drops every CHECK constraint on `store_orders` whose definition mentions `status`** (except loyalty ones). Re-adds `status ∈ {new, confirmed, processing, shipped, out_for_delivery, delivered, cancelled, returned}` and `payment_status ∈ {pending, paid, failed, refunded, partially_refunded}` as `NOT VALID`.
- Drops the `(order_id, event_type)` unique constraint on `store_notification_events` and adds `(order_id, event_type, channel)`.
- Replaces the event-type CHECK on `store_loyalty_ledger` with a superset (`NOT VALID`).
- Adds FK `store_loyalty_redemptions.account_id → store_loyalty_accounts`. **This fails if orphan rows exist.**

### 3.3 `202612140003_order_payment_functions.sql`

All functions are `security definer` with `search_path=''`. All are service-role only unless noted.

| Function | Purpose |
|---|---|
| `confirm_paid_order_and_decrement_stock(uuid,text,text)` | **Replaces** the existing function (same signature, so no overload). In one transaction, after locking the order: claims coupon usage, decrements variant or product stock (conditional on stock ≥ qty), writes the sale ledger, increments `sales_count`, marks paid/confirmed, consumes reserved points, awards loyalty points and referral bonus. Idempotent. A capture on a cancelled order is flagged "refund required". |
| `cancel_store_order` | Cancels unshipped orders; restocks if stock was taken; returns points; releases coupon if unpaid |
| `mark_store_order_payment_failed` | Pending → failed; releases points and coupon |
| `begin_store_refund` / `complete_store_refund` | Reserve the refund amount under a lock (no over-refund); record the result; set `refunded`/`partially_refunded` |
| `check_rate_limit` | Fixed-window counter in `rate_limits` |
| `search_products` | `security invoker` (RLS applies): full-text + trigram + ILIKE (escaped); anon allowed |
| `get_my_store_orders()` | **Dropped and recreated** with more columns. Customer's own orders by `user_id`, or by verified phone in the JWT |
| `track_store_order` | Guest lookup by order number + email/phone; service role only (called through the rate-limited API) |
| `log_admin_change()` + triggers `*_admin_audit` on 10 tables | Writes `admin_audit_logs` for browser-made admin changes |
| `sync_product_stock_from_variants()` + trigger | Keeps `products.stock_quantity` equal to the sum of active variant stock |

### 3.4 `202612140004_store_settings_and_content.sql`

All inserts use `on conflict do nothing`, so existing values are never overwritten.
- **Settings:** `store`, `social`, `announcement`, `shipping` (₹0, unconfigured), `tax` (unconfigured), `orders`.
- **Categories (10):** 7 categories and 3 collections, all `show_on_home = true`.
- **Policy pages (9):** empty and **unpublished**.

Copy needing owner confirmation:
- The announcement text "Thoughtfully chosen · Beautifully yours" is new.
- "Secure payments with Razorpay" should stay hidden until payments are live.
- The tagline and the WhatsApp number are taken from the existing site.

### 3.5 Destructive operations

No `DROP TABLE`, `DROP COLUMN`, `TRUNCATE` or `DELETE` of business data, and no column type changes. The destructive-class operations are:

1. **Drop all RLS policies** on 6 tables (recreated in the same migration).
2. **Drop CHECK constraints** on `store_orders` status columns and `store_loyalty_ledger.event_type` (replaced by supersets, `NOT VALID`).
3. **Drop the notification unique constraint** (replaced by a wider one).
4. **Drop and replace `get_my_store_orders()`** and the `on_auth_user_created` trigger.
5. **Table rewrites** for two generated columns on `products` and `store_orders`. These take short exclusive locks; seconds at this data size.

### 3.6 Effect on existing customer and order data

- **Existing orders:** no values change.
  - New columns default safely: `shipping_paise` 0, `refunded_paise` 0, `source` `'checkout'`.
  - `payable_paise` is computed from existing columns.
  - Old orders have no `user_id`, so customers see them only through phone-verified sign-in (as before).
- **Legacy status values:** if any existing order has a `status` or `payment_status` outside the new lists, the row stays, but **any later update to it fails** until the value is mapped. Pre-flight P5 checks this.
- **Old enquiries:** orders created by the old product-page enquiry form get `source = 'checkout'` by default. They will show in customers' order history if their phone matches. Decide whether to backfill `source = 'enquiry'` for orders without `razorpay_order_id` (P6).
- **Existing users:** no `profiles` rows are created for them. The trigger covers new sign-ups only. A backfill is suggested in P7.
- **Breaking for the code currently on `main`:**
  - The old product page inserts enquiries into `store_orders` **from the browser**. After 0001 that is denied, so the old enquiry form fails until the new code is deployed.
  - Catalogue and storage policies that checked `app_metadata.store_role` are replaced. Anyone who was admin only through `app_metadata` (and not in `store_admins`) loses admin access.
- **Coupons:** `promo_codes` is no longer readable by anon. The new code validates coupons server-side.

### 3.7 Compatibility risks to check before running (production schema is unverified because the project is paused)

| ID | Risk | Pre-flight query |
|---|---|---|
| C1 | `pg_trgm` already installed in schema `public` → `extensions.gin_trgm_ops` fails | `select extnamespace::regnamespace from pg_extension where extname='pg_trgm';` |
| C2 | A `profiles` table already exists with a different shape → grants and policies fail | `\d public.profiles` |
| C3 | Orphan `store_loyalty_redemptions` rows → FK add fails | see P8 |
| C4 | The notification unique constraint has a different name → the old constraint stays and blocks WhatsApp rows | `select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.store_notification_events'::regclass;` |
| C5 | An existing `on_auth_user_created` trigger is replaced | `select tgname, tgfoid::regproc from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal;` |
| C6 | Existing `product-images` bucket has no size/MIME limits (`on conflict do nothing` won't add them) | `select id, public, file_size_limit, allowed_mime_types from storage.buckets;` |
| C7 | Production is **PostgreSQL 17**; local tests ran on 16 | Run the migrations on a Supabase branch or staging copy first |
| C8 | Remote migration history differs from the repo (objects created by hand) | `supabase migration list` |

### 3.8 Safe migration execution checklist (do **not** run without approval)

Pre-flight (read-only, after restoring the project):
- [ ] P1. Restore the project in the Supabase dashboard; wait for `ACTIVE_HEALTHY`.
- [ ] P2. Take a backup (Dashboard → Database → Backups). Download a `pg_dump` of `public` and `storage` metadata.
- [ ] P3. `supabase migration list` and compare with `supabase/migrations/`. For files whose objects already exist in production but are missing from history (likely `202611170000`), use `supabase migration repair --status applied <version>` rather than running them blind.
- [ ] P4. Run queries C1–C6 and record the results.
- [ ] P5. `select status, payment_status, count(*) from store_orders group by 1,2;`. Every value must be in the new lists.
- [ ] P6. `select count(*) from store_orders where razorpay_order_id is null;`. Decide on backfilling `source='enquiry'`.
- [ ] P7. Decide on a profile backfill: `insert into profiles(id,email) select id,email from auth.users on conflict do nothing;`
- [ ] P8. `select count(*) from store_loyalty_redemptions r left join store_loyalty_accounts a on a.id=r.account_id where a.id is null;` must be 0.

Rehearsal:
- [ ] R1. Create a Supabase **branch** (or a staging project restored from the backup). Apply all pending migrations there.
- [ ] R2. Point a Vercel Preview at the branch with test-mode keys. Run the admin checklist (§5) and the Razorpay test checklist.
- [ ] R3. Run Security and Performance Advisors on the branch; fix any errors.

Production (in a low-traffic window, with approval):
- [ ] X1. Announce a short maintenance window. The old enquiry form breaks between X2 and X3.
- [ ] X2. `supabase db push` (production). Watch for errors; stop at the first failure. Each migration runs in its own transaction.
- [ ] X3. Immediately merge the PR (or promote the already-built Preview) so production runs the new code.
- [ ] X4. Smoke test: home, shop, product page, search, checkout up to the payment window, admin login.
- [ ] Rollback plan: the code rolls back with Vercel "Instant Rollback" to `dpl_FaSg…`, **but the old code is incompatible with the new policies**. The realistic rollback is restore-from-backup plus the old deployment together. Rehearse in R1.

---

## 4. Security findings (Task 3)

### 4.1 Verified controls

| Area | Result | Evidence |
|---|---|---|
| Customer/admin authorization | ✅ | Admin = `store_admins` row only. All 7 `/api/admin/*` routes call `requireAdmin()` (server-side lookup with the service role). RLS on all tables; 39 RLS assertions including "customer cannot promote self" and "admins cannot write orders from the browser". |
| Service-role key isolation | ✅ | `createAdminClient` lives in a `server-only` module. No `"use client"` file imports it. Built client bundles were scanned: no secret variable names or test secrets. No `NEXT_PUBLIC_` secret. |
| Payment signature verification | ✅ | HMAC-SHA256 with timing-safe compare and a hex-format check. The signature is checked **before** any DB work. Payment is accepted only after a server-side fetch from Razorpay shows `captured` with the matching order id, amount and INR. |
| Webhook replay protection | ✅ | Raw-body HMAC. `x-razorpay-event-id` is stored and processed once. The confirmation itself is idempotent (row lock, unique payment id, stock-adjustment marker). Tested with replays and a forged signature. |
| Inventory race conditions | ✅ for stock integrity | Conditional atomic decrement (`stock ≥ qty`) inside a transaction holding a row lock on the order, so stock never goes negative. **But see H1** for what happens to the losing buyer. |
| Duplicate checkout submission | ✅ | A client `checkout_token` with a unique index: a resubmit returns the same Razorpay order. A paid order cannot be paid again. Verify and confirm are idempotent. |
| CSRF | ✅ | Same-origin check on state-changing routes. |
| XSS | ✅ (code review) | No raw HTML rendering. JSON-LD is escaped (`<` → `<`). Owner content uses the `RichText` allow-list (protocol-relative links blocked, unit-tested). |
| File uploads | ✅ | Buckets limited to 5 MB and jpeg/png/webp. The customer upload route checks MIME type, size and **magic bytes**, is rate-limited (10/hour), and stores files in a private bucket under random names. Admin uploads are also checked client-side, and Storage policy requires admin. |
| Rate limiting | ✅ | DB-backed, hashed IPs. Fails open on limiter outage, which is logged. |
| Secrets in Git | ✅ | None in history. |

### 4.2 Open findings

No **critical** vulnerabilities were found. One **high**-severity issue (business and payment integrity, not a data breach):

**H1 — High: captured payment with no stock (or an exhausted coupon) is stuck and the webhook keeps failing**

- **Cause:** stock is checked when the order is created but only *taken* at payment confirmation. For one-of-a-kind pieces, two customers can both pay for the last unit.
- **Effect on the second payment:**
  - Confirmation raises "Insufficient stock". Verify returns 500 ("being reconciled"), and the order stays `pending` although money was captured.
  - The webhook returns 500 on every retry. Razorpay retries, and persistent failures can lead Razorpay to disable the webhook.
  - The admin refund button requires `payment_status = paid`, so it cannot refund this order. It must be refunded manually in the Razorpay dashboard.
- **Recommended fix (needs approval):**
  - Mark such orders as `payment_review` (or paid + "out of stock — refund required" note).
  - Return 200 to the webhook for this permanent condition.
  - Surface the order in admin with a refund action, and optionally auto-refund.
  - Alternatively, reserve stock for ~15 minutes at checkout.

**Medium**

- **M1 — CSP has no `script-src`/`connect-src`.** XSS defence-in-depth relies on React escaping alone. Add a nonce-based CSP (Next middleware) allowing `checkout.razorpay.com`, Supabase and `api.razorpay.com`, then verify with Razorpay test mode.
- **M2 — Customers can read every column of their own orders via the REST API,** including `admin_note` (internal staff notes, e.g. "refund required") and `razorpay_signature`. Fix: drop the "Customers read own orders" policy (the storefront uses the `get_my_store_orders()` RPC, which returns safe columns), or move internal notes to an admin-only table.
- **M3 — Process risks:** the repository is public, `main` is unprotected, and a push to `main` deploys to production. Add branch protection and CI.
- **M4 — Vercel Deployment Protection (SSO) is on for previews.** Razorpay webhooks to a Preview URL will be blocked. For test-mode webhook testing, use a Protection Bypass for Automation token, or test on a staging domain.

**Low**

- **L1:** `Permissions-Policy` allows `microphone=(self)` though no feature uses it. Change it to `microphone=()`.
- **L2:** `recordPayment` upserts the payment row before checking that the payment belongs to the order. This is not exploitable (the signature or a signed webhook binds the pair), but the check should come first.
- **L3:** Vercel limits request bodies to ~4.5 MB, so 4.5–5 MB customer uploads will fail with a platform error. Lower the limit to 4 MB in the UI and the route.
- **L4:** `HSTS` is set with `preload; includeSubDomains`. Confirm this before attaching a custom domain, because preload is hard to undo.
- **L5:** Public `site-media`/`product-images` buckets allow listing object names (a Supabase advisor warning). Acceptable for public product photos.
- **L6:** The Vercel project uses Node `26.x` while `engines` is `>=22`. The builds succeed; consider pinning 22 LTS for predictability.

---

## 5. Admin readiness (Task 5)

### 5.1 Creating the first admin securely

1. The owner signs up on the live or staging site (`/account`) with their email and confirms it.
2. A Supabase project owner opens **Dashboard → SQL Editor** (runs as `postgres`, not through the app) and runs:
   ```sql
   insert into public.store_admins (user_id)
   select id from auth.users where email = '<owner email>' and email_confirmed_at is not null;
   ```
3. The owner signs out and in again, then opens `/admin`.
4. To remove an admin, `delete from public.store_admins where user_id = '…';` takes effect on the next request.

No app screen, API or environment variable can grant admin, by design.

### 5.2 Why customers cannot promote themselves

- `store_admins` has **no insert/update/delete grant** for `anon` or `authenticated`. RLS lets a user see only their own row. A DB test confirms the insert fails with `insufficient_privilege`.
- `is_store_admin()` reads only `store_admins`. User-editable metadata (`user_metadata`, `app_metadata`) is no longer used anywhere.
- `profiles` has no role column, and only `full_name`/`marketing_opt_in` are updatable.
- Admin APIs re-check membership server-side on every call.

### 5.3 Admin functionality test checklist (run on staging with test keys)

- [ ] A non-admin signed-in user opening `/admin` sees "access required"; `/api/admin/orders/<id>` returns 403.
- [ ] Dashboard stats load.
- [ ] Products:
  - [ ] Create a draft (not visible in the shop), add photos (primary, alt text), publish, and confirm it is visible within ~1 minute.
  - [ ] Edit price; the audit log shows the change.
  - [ ] Upload: reject a >5 MB file and a non-image.
- [ ] Variants: add 2 with stock; product stock equals the sum. A sold-out variant is disabled on the product page.
- [ ] Categories/collections: create, reorder, hide; assign a product to a collection.
- [ ] Orders: place a test-mode order, then:
  - [ ] Change the status confirmed → processing → shipped with tracking; the customer email arrives and the track page shows tracking.
  - [ ] Cancel an unshipped paid order: stock is restored.
  - [ ] Partial refund, then full refund: status updates. Over-refund is rejected.
  - [ ] Print the invoice.
- [ ] Promotions: create a coupon with a minimum and usage limit; checkout applies and enforces it.
- [ ] Storefront: banner (schedule, link validation), announcement bar.
- [ ] Pages: publishing is blocked without the approval checkbox; once approved, the page is live.
- [ ] Settings: shipping fee and threshold reflected in the checkout quote; tax/GSTIN shown on the invoice.
- [ ] Reviews: approve or reject a review; only approved ones appear.
- [ ] Notifications: a failed email can be retried from admin.
- [ ] Audit log lists all of the above with the acting admin.

---

## 6. Live integration readiness (Task 4)

| Integration | Code ready | Account/config status (checked read-only) | Verdict |
|---|---|---|---|
| **Supabase production** | ✅ | Project `jubopzqecnbmjtfzngph` (ap-southeast-1, Postgres 17) **INACTIVE/paused**. New migrations not applied. Advisors not run. Auth redirect URLs, SMTP and providers not checked. | ❌ |
| **Razorpay test mode** | ✅ (mock-verified) | No keys in Vercel. Webhook not created. No real test-mode payment made. | ⏳ |
| **Email (Resend)** | ✅ | No `RESEND_API_KEY`. Sender domain not verified. No email sent. | ⏳ |
| **WhatsApp Cloud API** | ✅ (optional) | No token or phone number id. Templates `kc_<event>` not approved. Nothing sent. | ⏳ optional |
| **Vercel** | ✅ | Project `kurinji-creations` exists; production = `main` @ `167a569`; previews of this branch build READY. Production env has **only** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (same value for all environments). | ⚠️ |
| **Domain** | — | Only `kurinji-creations.vercel.app`. No custom domain attached. | ⚠️ owner decision |

---

## 7. Required environment variables

Set these separately for **Production** and **Preview/Development** in Vercel. ✅ = currently set in Vercel.

| Variable | Scope | Status | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | ✅ (all envs, same project) | Use a separate staging project or branch for Preview |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | ✅ (all envs) | Same as above |
| `SUPABASE_SERVICE_ROLE_KEY` | server | ❌ missing | Required for checkout, payments, webhooks, admin APIs |
| `NEXT_PUBLIC_SITE_URL` | public | ❌ missing | Canonical URL, sitemap, auth redirects |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | server | ❌ missing | Test keys only until live is authorised |
| `RAZORPAY_WEBHOOK_SECRET` | server | ❌ missing | Different value per mode |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | server | ❌ missing | Verified domain required |
| `RATE_LIMIT_SALT` | server | ❌ missing | Random string |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | public | ❌ missing | Chat button (falls back to the existing number 919345858353) |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_TEMPLATE_LANGUAGE` | server | optional | Only after templates are approved |
| `RAZORPAY_API_BASE` | — | must stay **unset** | Test-only; ignored for live keys |

---

## 8. External account configuration steps

1. **Supabase:**
   - Restore the project and back it up.
   - Auth → URL configuration: Site URL and redirect `https://<domain>/auth/callback` (plus the Preview URL pattern).
   - Enable "Confirm email".
   - Set custom SMTP (Resend) for auth emails.
   - Optionally set up the Google provider (OAuth client in Google Cloud) and the Phone provider (SMS vendor; MSG91 or Twilio with DLT registration for India).
   - Create the first admin (§5.1).
2. **Razorpay:**
   - Generate Test Mode keys.
   - Create a webhook to `https://<staging-or-prod>/api/payments/webhook` with events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed` and a secret.
   - Later: KYC, settlement account, a Live webhook with a new secret, and Live keys in Production only.
3. **Resend:** add and verify the sending domain (SPF/DKIM DNS records), create an API key, and set `RESEND_FROM_EMAIL`.
4. **WhatsApp (optional):**
   - Meta Business verification and a WhatsApp Business Account phone number.
   - Create and approve the 10 `kc_<event>` templates (3 body parameters each).
   - Create a permanent system-user token.
5. **Vercel:**
   - Add the env vars per environment.
   - Optionally add Protection Bypass for Automation (Razorpay webhooks on previews).
   - Add the custom domain and DNS, then update `NEXT_PUBLIC_SITE_URL` and the Supabase redirect URLs.
6. **GitHub:** protect `main` (PR required, status checks). Optionally make the repository private.
7. **Google Search Console:** verify the final domain and submit `/sitemap.xml`.

---

## 9. Safe deployment sequence

1. **Approve fixes** for H1 and M2 (and optionally M1, L1–L3). Implement, test and push to the branch.
2. **Staging:**
   - Restore Supabase (or create a branch or staging project).
   - Run pre-flight P1–P8 and rehearsal R1–R3.
   - Configure Preview env vars with test keys.
3. **Test mode on staging:**
   - Run the Razorpay checklist (`docs/razorpay-setup.md`) and the admin checklist (§5.3).
   - Confirm email delivery.
   - Lighthouse and accessibility pass with real product photos.
4. **Owner content:**
   - Products, photos and stock.
   - Shipping and tax settings.
   - Policy texts approved and published.
   - Banners.
5. **Production database:** with approval, follow X1–X2 in a quiet window.
6. **Production code:** with approval, follow X3 immediately (merge the PR, which auto-deploys `main`). Then the X4 smoke test.
7. **Payments remain in Test Mode in production** until the owner separately authorises live payments. Then switch keys, create the live webhook, and make one small real order and refund it.
8. Attach the custom domain, then update the site URL and auth redirects. Submit the sitemap.

---

## 10. Final production launch criteria

All must be true:

- [ ] H1 fixed (or the owner accepts the manual process in writing). M2 fixed.
- [ ] Migrations applied to production with a verified backup; Supabase advisors show no errors.
- [ ] All required env vars set per environment; no test values in Production.
- [ ] Razorpay Test Mode checklist passed against **real Razorpay** (success, failure, cancel, duplicate, webhook, partial and full refund, amount match).
- [ ] Admin checklist (§5.3) passed on staging by the owner.
- [ ] Order confirmation email received from the verified domain.
- [ ] Real catalogue entered. Shipping and tax configured. All policy pages approved and published.
- [ ] `npm run lint`, `tsc`, `npm test`, `npm run test:db`, `npm run test:e2e` and `npm run build` green on the release commit.
- [ ] `main` protected; PR reviewed and approved by the owner.
- [ ] Written owner approval for (a) production deploy and (b) switching Razorpay to Live.
