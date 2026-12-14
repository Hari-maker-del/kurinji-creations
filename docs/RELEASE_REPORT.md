# Release report — Kurinji Creations storefront

Branch: `claude/kurinji-creations-ecommerce-363w2m` · Status: **ready for staging, not deployed**

## What was built

| Area | Status |
|---|---|
| Design system (ivory / champagne gold / charcoal, Italiana + Inter), header, search overlay, footer | Done |
| Home page sections driven by the database (banners, categories, collections, new arrivals, trending, best sellers, testimonials, newsletter, announcement) | Done. Sections hide when they have no data |
| Shop / category / collection / new arrivals: filters (price, material, colour, occasion, stock), sorting, pagination, quick view, badges | Done |
| Product page: gallery and zoom, variants, stock, wishlist, enquiry and customisation upload, reviews, recently viewed, JSON-LD | Done |
| Search: overlay suggestions, results page, DB function and indexes | Done |
| Wishlist (guest plus account) and bag (persistent, server-recalculated) | Done |
| Checkout: contact → address (Indian PIN, mobile and state validation; saved addresses) → review (coupon, referral, points) → payment | Done |
| Razorpay: server orders, signature and capture verification, webhook, idempotency, release on cancel, admin refunds | Implemented and tested against a mock. **Razorpay Test Mode verification still pending** |
| Order lifecycle, unique order numbers, invoices, tracking, email and official-WhatsApp notifications with retry | Done (providers need credentials) |
| Accounts: email sign-up and verification, login, reset password, profile, addresses, orders, invoices, rewards | Done |
| Admin: dashboard, products, variants and photos, categories, orders (status, tracking, cancel, refund, invoice), promotions, customers, banners and announcement, pages (approval gate), settings, reviews, audit log | Done |
| SEO: metadata, OG, sitemap, robots, canonical, JSON-LD; security headers | Done (CSP partial, see below) |

## Tests (all passing at release)

| Suite | Result |
|---|---|
| `npm run lint` | 0 errors (3 warnings: `<img>` in legacy admin previews) |
| `npx tsc --noEmit` | Pass |
| `npm test` (Vitest) | 50 / 50 |
| `npm run test:db` (migrations + RLS + order/payment lifecycle) | 83 assertions pass |
| `npm run test:e2e` (Playwright, mobile + tablet + desktop) | 27 / 27 |
| `npm run build` | Pass |

The e2e journeys cover:
- browse, filter and search
- product variants and wishlist
- policy publish gate and 404
- checkout with field validation and a coupon
- verified payment and stock decrement
- bag cleared after payment
- webhook replay idempotency and forged-webhook rejection
- cancelled payment, tampered signature, and order tracking

Bugs found and fixed by the tests:
- An ambiguous catalogue join broke product listing.
- Failed database reads were cached for 5 minutes.
- "₹908.1" was shown instead of "₹908.10".
- Protocol-relative links were accepted in page text.

**Not covered by automated tests:** admin UI flows (require Supabase Auth), real email and WhatsApp delivery, Google and mobile-OTP sign-in, and real Razorpay.

## Credentials required (names in `.env.example`)

| Credential | Needed for |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Checkout, payments, webhooks, admin APIs |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Test keys first |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook verification |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Order emails; needs a verified domain |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_LANGUAGE` | Optional, Meta-approved templates |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `RATE_LIMIT_SALT` | Site URL, chat button, rate limiting |

No credentials were fabricated and none are committed.

## Decisions needed from the business owner
1. Restore the paused Supabase project, and approve applying migrations `202612140001`–`0004` (additive; back up first).
2. Shipping fee and free-shipping threshold. Until these are set, shipping is ₹0.
3. GST treatment and GSTIN for invoices.
4. Text for every policy page (About, Contact, Privacy, Terms, Shipping, Returns/Refund, Cancellation, Care, FAQ), approved in admin before publishing.
5. Hero banners. Until one is uploaded, the home hero uses a placeholder stock photograph that should be replaced with Kurinji's own imagery.
6. WhatsApp Business templates and number; Resend sender domain.
7. Authorisation to switch Razorpay to Live mode, after the test-mode checklist.
8. Which store_admins accounts to create.

## Known limitations
- Guest orders are not automatically linked to an account created later with the same email.
- The CSP has no `script-src`/`connect-src` yet (needs nonce support and live Razorpay testing).
- The admin is a single large client page. It works, but some legacy product previews use `<img>`.
- Google and mobile-OTP sign-in buttons need those providers enabled in Supabase Auth.
- No analytics or tracking has been added, by design. Adding any requires a privacy-policy update.

## Launch checklist
- [ ] Supabase restored, backed up, migrations applied to staging, then production; advisors clean
- [ ] Owner account added to `store_admins`; auth redirect URLs and SMTP set
- [ ] Vercel env vars set per environment (test keys in Preview)
- [ ] Real products, photos, prices and stock entered
- [ ] Shipping, tax, banners and policies configured and approved
- [ ] Razorpay Test Mode checklist (`docs/razorpay-setup.md`) passed on Preview
- [ ] Order email received; WhatsApp template tested (if used)
- [ ] Lighthouse/accessibility pass on the Preview URL with real images
- [ ] Owner approval to deploy production and to enable live payments
