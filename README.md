# Kurinji Creations

A mobile-first jewellery storefront built with Next.js 15, React 19, TypeScript, Supabase and Vercel.

## Brand direction

Preserve the approved Kurinji Creations identity: the silver lotus and infinity logo, editorial serif typography, warm ivory and sand surfaces, deep brown accents and restrained muted-gold details. The customer experience should feel personal, calm and premium rather than like a generic marketplace.

## Application areas

- **Storefront** (`src/app/(store)`): home, shop, categories and collections, search, product pages, wishlist, bag, multi-step checkout, order success, order tracking, account (orders, invoices, addresses, profile, rewards) and policy/content pages.
- **Admin** (`/admin`): dashboard, products (variants, photos, collections, SEO), categories, orders (status, tracking, cancel, refund, invoice), custom requests, customers, promotions, storefront content, pages, settings, reviews and audit log. Access is limited to users in `public.store_admins` and enforced by the database (RLS) and server routes.
- **APIs** (`src/app/api`): checkout quote and creation, payment verification, the Razorpay webhook, order tracking, search, enquiries, newsletter, reviews and admin order operations.

All catalogue data comes from Supabase. No product data is hard-coded; empty states are shown instead.

## Local development

Requirements: Node.js 22 or later.

```bash
npm install
cp .env.example .env.local   # fill in development (test-mode) values
npm run dev
```

## Tests

| Command | What it covers |
|---|---|
| `npm test` | Vitest unit tests: validation, pricing, Razorpay signatures, cart parsing, sanitising, caching |
| `npm run test:db` | All migrations on a local PostgreSQL 16, plus RLS and order/payment lifecycle assertions |
| `npm run test:e2e` | Playwright on mobile, tablet and desktop against a local Postgres + PostgREST stack with a mock Razorpay API |

The e2e mock is **not** Razorpay Test Mode. See `docs/razorpay-setup.md` for the test-mode checklist that must pass before launch.

## Documentation

- `docs/AUDIT.md`: initial audit of the repository
- `docs/razorpay-setup.md`: payment flow, webhook and go-live checklist
- `docs/SECURITY.md`: security model and known gaps
- `docs/DEPLOYMENT.md`: Supabase and Vercel deployment steps, and owner-supplied content
- `docs/RELEASE_REPORT.md`: release status and launch checklist

## Rules

- Never expose service-role, Razorpay, Resend or WhatsApp secrets via `NEXT_PUBLIC_*` or commit `.env` files.
- Never mark an order paid from a browser callback alone.
- Policy text and business commitments are published only after owner approval.
- Live payments are switched on only with the business owner's authorisation.
