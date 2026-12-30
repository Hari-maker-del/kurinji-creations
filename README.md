# Kurinji Creations

A mobile-first marketplace for fashion accessories: store, seller portal and store admin in one Next.js 15 app on Supabase.

- **Store** `/`: search, categories, product pages, bag, checkout, orders, returns, rewards, support
- **Seller portal** `/seller`: application, listings, stock, orders, returns, coupons, ads, payouts
- **Store admin** `/admin`, with its own sign-in at `/admin/login`: approvals, orders, refunds, customers, sellers, home page, every page and text, coupons, delivery areas, roles, reports, and a record of each staff change

What is done, tested and blocked: [MASTER_FEATURE_CHECKLIST.md](MASTER_FEATURE_CHECKLIST.md).

## Run it

Needs Node.js 22 and, for the local database, Linux with PostgreSQL 16.

```bash
npm install
npm run stack    # local Postgres, sign-in, data API, payment stand-in and demo products; replaces the local database
npm run dev      # http://localhost:3000
```

Demo sign-in: `owner@demo.test`, `seller@demo.test` or `shopper@demo.test` with `demo-password-1`. They exist only locally.

## Check it

```bash
npm run typecheck && npm run lint && npm run test:unit
npm run test:db                     # rules for money, stock and access, against the local database
npm run build && npm run test:e2e   # whole journeys on a phone screen, layout at 10 widths, accessibility
```

GitHub runs the same checks on every pull request.

## Documents

[Audit of the earlier code](docs/audit.md), [architecture](docs/architecture.md), [data model](docs/data-model.md), [services and costs](docs/services-and-costs.md), [putting it live and recovery](docs/deployment.md), [Razorpay](docs/razorpay-setup.md), [roadmap](docs/roadmap.md)

## House rules

- Never put a secret in a `NEXT_PUBLIC_` variable or in the repository.
- Change prices, stock, order states and money only through the database functions.
- Staff access comes from `store_admins` and `staff_members`, never from data the user can edit.
- Do not add made-up products, reviews, ratings or tracking to the live store.
