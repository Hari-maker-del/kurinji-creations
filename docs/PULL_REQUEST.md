# Pull request (prepared, not opened)

**Title:** Production storefront, checkout with Razorpay, admin and test suites

**Base:** `main` ← **Head:** `claude/kurinji-creations-ecommerce-363w2m` (fast-forward, 7 commits)

> ⚠️ Merging deploys to production (Vercel production branch is `main`). Do not merge until the database migrations have been applied to production: see `docs/PRE_LAUNCH_CHECKLIST.md` §3.8 and §9.

## Summary
- **Storefront rebuild:**
  - brand design system
  - database-driven home page, shop, categories and collections, search, product pages with variants
  - wishlist, bag, multi-step checkout with Indian address validation
  - order success and tracking, account area with invoices, policy pages with an owner-approval gate
- **Payments:**
  - prices recalculated server-side
  - Razorpay order creation, signature and captured-payment verification
  - signed and de-duplicated webhook
  - idempotent confirmation with atomic stock, coupon and loyalty updates
  - admin refunds
- **Admin:**
  - order manager (status, tracking, cancel, refund, invoice)
  - variants, photos and collections
  - banners and announcement, pages, settings, reviews, audit log
- **Database:** 4 new migrations, plus a baseline reconstruction. RLS on every table; admin access comes only from `store_admins`.
- **Tests:**
  - 50 unit tests
  - 83 database assertions
  - 27 Playwright tests on mobile, tablet and desktop against a local stack with a mock Razorpay API
- **Docs:** security, deployment, Razorpay setup, release report, pre-launch checklist.

## Migrations
`202612140001`–`202612140004` (reviewed in `docs/PRE_LAUNCH_CHECKLIST.md` §3). No table or column drops and no data deletion. Policies and status constraints are replaced. Two generated columns cause brief table rewrites.

## Test plan
- [x] `npm run lint` (0 errors), `npx tsc --noEmit`, `npm run build`
- [x] `npm test`, `npm run test:db`, `npm run test:e2e`
- [ ] Razorpay Test Mode on staging (real Razorpay)
- [ ] Admin checklist on staging
- [ ] Email delivery

## Known open items before go-live
- H1: a captured payment for a sold-out last piece needs a review/refund path.
- M2: restrict customers' direct reads of their own order rows (internal notes).
- M1: nonce-based CSP.
