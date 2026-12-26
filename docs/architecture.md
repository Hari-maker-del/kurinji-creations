# Architecture

One Next.js 15 app on Vercel serves the store, seller portal (`/seller`) and store admin (`/admin`). Supabase provides Postgres, sign-in and file storage.

```mermaid
flowchart LR
  B[Phone or browser] --> N[Next.js on Vercel]
  B -->|sign-in, own data under row security| S[(Supabase)]
  N -->|service key, server only| S
  B -->|card and UPI details| R[Razorpay]
  R -->|signed webhook| N
  N -->|order, status, refund| R
  N --> E[Resend email]
  N -.->|optional| A[Claude API]
```

## Rules that matter

- **The database holds the money, stock and state rules.** `place_order` prices the bag, checks stock and reserves it in one transaction. Triggers block any order state change that is not in the allowed list.
- **One path marks an order paid:** `confirmPayment` in `src/lib/payments/confirm.ts`. It asks Razorpay for the payment and compares order, amount, currency and captured state. Both the browser return and the webhook go through it, and repeating it changes nothing.
- **Unpaid orders** hold stock for the time set in admin, then `expire_unpaid_orders` releases it.
- **Refunds** are queued by the database and sent only when a person with the finance role presses the button. Claiming the row plus a fixed key at Razorpay prevents a second payment.
- **Sellers see only their own rows.** Row level security enforces it; pages only hide what is already closed.
- **Seller money** is a ledger: sale, commission, reversal, ad clicks, payout. A sale becomes payable after the return window.
- **Staff roles** map to permissions in `role_permissions`. Pages, API routes and database functions each check them.
- **AI features** read the public catalogue or a photo. They hold no tool that can place, change, pay for or refund an order.

## Where things are

| Path | Contents |
| --- | --- |
| `src/app/(store)` | Store, bag, checkout, account, help |
| `src/app/seller`, `src/app/admin` | Work portals; shared parts in `src/components/work` |
| `src/app/api` | Server routes: checkout, payments, shipments, refunds, AI |
| `src/lib/payments` | Payment interface and the Razorpay adapter. A second gateway implements the same `PaymentProvider` |
| `supabase/migrations` | Whole schema, in order. See [data-model.md](data-model.md) |
| `scripts/local-stack` | Real Postgres, Supabase Auth and PostgREST for development, with a Razorpay stand-in |

## Design

Colours, type, spacing and controls are tokens and classes in `src/app/globals.css`; the name and contact details are in `src/lib/brand.ts`. The interface is light only: accurate product colour matters more here than a dark theme. The earlier README described a warm ivory and brown palette. This build uses white, ink, sapphire and violet taken from the kurinji flower. To go back, change the colour tokens.
