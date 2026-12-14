# KURINJI CREATIONS — Repository Audit (Phase 1)

Audit date: 2026-12-14 · Branch audited: `claude/kurinji-creations-ecommerce-363w2m` @ `167a569`

## 1. Stack and versions

| Area | Found |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19, TypeScript 5.7 (`strict: true`) |
| Styling | Tailwind CSS 4 (imported, barely used) + large hand-written CSS files (`globals.css` 62 KB, `admin.css` 26 KB, `marketplace.css` 22 KB) |
| Fonts | Google Fonts via CSS `@import` (Inter + Italiana) — render-blocking |
| Data | Supabase (`@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.119) |
| Payments | Razorpay Standard Checkout via REST (`fetch`), no SDK |
| Email | Resend REST API |
| Hosting | Vercel (`kurinji-creations.vercel.app` hard-coded in robots/sitemap) |
| Tests | **None** (no test runner, no test files) |
| Lint | `npm run lint` runs `eslint` but **no ESLint config exists** → lint is non-functional |
| Build | `next build` **fails without env vars** (`/admin` prerender throws). Succeeds when the public Supabase vars are present. |

Supabase project `jubopzqecnbmjtfzngph` ("Kurinji Creations") is currently **paused (INACTIVE)**. The live schema could not be inspected; the schema below is reconstructed from code and migrations.

## 2. Feature classification

Legend: ✅ Complete · 🟡 Partially implemented · ❌ Not implemented · 🔴 Broken · 🔐 Requires security improvement

### Storefront
| Feature | Status | Notes |
|---|---|---|
| Brand homepage (`/`) | 🟡 | Editorial brand page only. No product sections (categories, best sellers, new arrivals, testimonials, newsletter, search, bag/wishlist icons). |
| About page | ✅ | Static copy. |
| Shop listing (`/shop`) | 🟡 | Fully client-rendered (no SSR/SEO). Category list hard-coded (does not match DB). Filters: category + max price only. Sort "newest" just reverses the array. No pagination, no material/colour/occasion/availability filters, no quick view. |
| Product detail (`/products/[slug]`) | 🟡 | Client-rendered (no metadata / structured data). Gallery + lightbox, stock, qty, add to bag, buy now. Missing SKU, discount display, dimensions, colour, delivery info, recently viewed on PDP. Wishlist heart is local state only (not persisted). WhatsApp links use `wa.me/?text=` with **no number** 🔴. |
| Order enquiry on PDP | 🔐 | Inserts directly into `store_orders` from the browser with the anon key → the DB must allow anonymous inserts into the orders table with client-chosen prices/statuses. |
| Search | 🟡 | Client-side substring filter over the loaded list; voice search. No overlay, suggestions, results page or DB index. |
| Wishlist | 🟡 | `localStorage` only; not retained after login, not on PDP. |
| Cart | 🟡 | `localStorage` array of product ids. No server persistence, no shipping calculation, no variants. |
| Checkout (`/checkout`) | 🟡 | Single page; address is one free-text field + PIN; email optional; phone validated only by length. No shipping calculation, no saved addresses, no order review step. Server recalculates prices ✅. |
| Coupons | ✅ | Server validation + atomic redemption after payment. |
| Loyalty points & referrals | ✅/🔴 | Implemented, but the latest migration **regressed** the payment-confirmation function (see §4). |
| Order success page | 🔴 | Regex is written as `/^\\d{1,20}$/` → never matches, so every customer sees "We're checking your order" even after a verified payment. |
| Policy pages (privacy, terms, shipping, returns, cancellation, care, FAQ, contact) | ❌ | |
| Guest order tracking | ❌ | |
| Newsletter | ❌ | |
| Reviews / testimonials | ❌ | |

### Accounts
| Feature | Status | Notes |
|---|---|---|
| Phone OTP login/sign-up | ✅ | Supabase phone auth. |
| Google OAuth | ✅ | Requires linking a phone afterwards. |
| Phone + password, reset via SMS | ✅ | |
| Email registration / verification / password reset | ❌ | Account page refuses users without a phone number. |
| Profile, saved addresses, order details, account wishlist | ❌ | Order history list exists (matched by phone). |

### Payments (Razorpay)
| Feature | Status | Notes |
|---|---|---|
| Server-side order creation | ✅ | Amount computed on server. |
| Signature verification (client callback) | ✅ | HMAC + `timingSafeEqual`, then fetches payment and requires `captured`, amount and currency match. |
| Webhook | 🟡 | Signature verified. Handles `payment.captured`, `order.paid`, `payment.failed` (failed only releases loyalty points; order is not marked failed). No event de-duplication table, no `refund.*` handling. |
| Payment transaction records | ❌ | Only ids stored on the order row. |
| Refunds | ❌ | |
| Duplicate order prevention | 🟡 | Confirmation is idempotent; checkout creates a new pending order on every click. |
| Docs | 🔴 | `docs/razorpay-setup.md` states the checkout button and webhook are "not yet connected" — outdated. |

### Admin (`/admin`)
| Feature | Status | Notes |
|---|---|---|
| Authorization | 🔐 | UI checks `store_admins`; product/category/image/storage **RLS checks `auth.jwt()->app_metadata->store_role`** — two different sources of truth. API routes check `store_admins` server-side ✅. |
| Products CRUD, images, publish | ✅ | Client-side via RLS. Upload has no client MIME/size validation (bucket enforces 5 MB + JPEG/PNG/WebP ✅). Delete is a hard delete (orders keep a JSON snapshot so history survives). |
| Variants | ❌ | |
| Categories | 🟡 | Create + toggle only; no edit, image or ordering. |
| Orders | 🟡 | List/search/filter/CSV export, status change + email. No tracking info, no detail view, no cancel-with-restock, no refunds, no invoices. Status values: `new, confirmed, processing, shipped, delivered, cancelled` (no out-for-delivery/returned). |
| Inventory | ✅ | Audited adjustments via `adjust_store_inventory` RPC. |
| Customers / analytics / loyalty / promotions / notifications | ✅ | Derived client-side from the last 100 orders (analytics are therefore truncated 🟡). |
| Banners, content pages, settings (store, shipping, tax, social) | ❌ | |
| Admin audit log | ❌ | Only inventory has a log. |

### Platform
| Feature | Status | Notes |
|---|---|---|
| SEO | 🟡 | Root metadata, robots and a 3-URL sitemap. No per-page/product metadata, no OG images, no canonical URLs, no structured data. Products missing from sitemap. |
| Images | 🔐/🟡 | Plain `<img>` everywhere; no `next/image` optimisation. Hero images are Unsplash stock photos. |
| Security headers | ❌ | No `next.config` at all. |
| Rate limiting | ❌ | Checkout, coupon validation, uploads, enquiry and webhook endpoints are unthrottled. |
| CSRF | 🟡 | Only `/api/payments/release` checks `Origin`. |
| Analytics / consent | ❌ | (Correctly none added.) |
| Notifications: email | ✅ | Resend, idempotent per order+event, retry from admin. |
| Notifications: WhatsApp | ❌ | Only `wa.me` links. |

## 3. Database (reconstructed)

In version control: `product_categories`, `products`, `product_images` (`supabase/setup/catalogue.sql`), `store_stock_adjustments`, `store_inventory_logs`, `promo_codes`, `store_promo_redemptions`, `store_loyalty_accounts`, `store_loyalty_ledger`, `store_referrals`, `store_notification_events`.

**Referenced by code/migrations but never created in the repository** (a fresh environment cannot be built from the repo):
- `public.store_admins`
- `public.store_orders` (and its columns `loyalty_*`, `razorpay_*`, `admin_note`, `customer_note`, `order_number` sequence…)
- `public.store_loyalty_redemptions`
- RPCs `reserve_store_loyalty_points`, `release_store_loyalty_redemption`
- `products.allows_customization`, `products.customization_notes`
- Storage bucket `customisation-references`

Missing entities required by the brief: profiles, product_variants, carts/cart_items, wishlists/wishlist_items, addresses, order_items, payments, reviews, banners, newsletter_subscribers, site_settings, admin_audit_logs.

## 4. Defects found

1. 🔴 **Payment-confirmation regression.** `202611230003_atomic_coupon_stock_payment_confirmation.sql` replaced `confirm_paid_order_and_decrement_stock` with a version that dropped: inventory sale logs, loyalty point earning, referral rewards, and consumption of reserved loyalty points (reserved points are never marked consumed). It also returns early on the stock ledger without the `payment_status='paid'` guard.
2. 🔴 `order-success` regex never matches (double-escaped `\\d`).
3. 🔴 PDP WhatsApp links have no phone number.
4. 🔴 Build fails when env vars are missing (admin page creates the Supabase client during prerender).
5. 🔐 Anonymous `store_orders` insert from the browser (enquiry form).
6. 🔐 Split admin authorization (`app_metadata.store_role` vs `store_admins`).
7. 🔐 No rate limiting, no security headers.
8. 🟡 `payment.failed` does not mark the order failed nor release the coupon.
9. 🟡 Checkout API reveals raw DB error messages (`reserveError.message`).
10. 🟡 Lint script non-functional; no tests.
11. 🟡 Hard-coded WhatsApp number / Instagram handle / domain scattered across files.

## 5. Implementation roadmap

| Phase | Scope |
|---|---|
| 1 | This audit; ADR document; env and tooling fixes (lint config, test runners, build without env). |
| 2 | Design system tokens + shared components (header with search/account/wishlist/bag, announcement bar, footer, product card, skeletons, toasts); new homepage. |
| 3 | Server-rendered catalogue: category pages, URL-driven filters/sort/pagination, PDP with metadata, variants, zoom, recently viewed, quick view; search overlay + results page backed by a DB search function. |
| 4 | Baseline migration reconstructing missing objects; unified `is_store_admin()` RLS; new commerce tables; restored payment-confirmation function; SQL RLS test-suite. |
| 5 | Cart/wishlist context with server sync for signed-in users; multi-step checkout with structured address, server quote, shipping rules. |
| 6 | Payments table, webhook de-duplication, failure handling, refunds. |
| 7 | Extended order lifecycle, tracking, cancellation with restock, invoices, email + WhatsApp Cloud API notifications, guest order tracking. |
| 8 | Admin: variants, categories/collections, banners, content pages, settings, order detail/refund/tracking, reviews moderation, audit log. |
| 9 | SEO (metadata, sitemap, JSON-LD), `next/image`, fonts, security headers, rate limiting, CSRF origin checks. |
| 10 | Vitest unit tests, SQL tests, Playwright smoke/journey tests, release report. |
