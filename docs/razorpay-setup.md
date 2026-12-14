# Razorpay setup

## How payment works

1. The browser sends only product ids, variant ids and quantities to `POST /api/checkout`.
2. The server recalculates prices, coupon, loyalty points and shipping from the database. It then creates a `store_orders` row (status `new`, payment `pending`) and a Razorpay order for the exact `payable_paise`.
3. Razorpay Standard Checkout opens in the browser.
4. On success the browser calls `POST /api/payments/verify`. The server:
   - checks the HMAC signature (`order_id|payment_id` with the key secret)
   - **fetches the payment from Razorpay**
   - accepts it only if it is `captured`, for the right order and amount
   - confirms the order in one database transaction, which decrements stock, records coupon and loyalty usage, and records the payment. A repeated call is a no-op.
5. The webhook (`POST /api/payments/webhook`) confirms the order even if the customer closes the browser before step 4. Events are signature-checked and de-duplicated by `x-razorpay-event-id`.
6. If the payment window is dismissed, `POST /api/payments/release` returns reserved coupon and points. Stock is only taken at confirmation, so it is never held by unpaid orders.
7. Refunds are admin-only, from the order screen, via `POST /api/admin/orders/[id]/refund`. Partial refunds are supported, and `refund.processed` / `refund.failed` webhooks reconcile the status.

A frontend callback alone never marks an order paid.

## Environment variables (server-only)

| Variable | Where to find it |
|---|---|
| `RAZORPAY_KEY_ID` | Dashboard → Account & Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Shown once when the key is generated |
| `RAZORPAY_WEBHOOK_SECRET` | The secret you type when creating the webhook |

Use **Test Mode** keys in Development and Preview. Put Live keys only in Vercel's Production environment, and only after the business owner authorises going live. Never prefix these with `NEXT_PUBLIC_`. `RAZORPAY_API_BASE` is for automated tests only and must stay unset in deployments.

## Webhook

- URL: `https://<your-domain>/api/payments/webhook`
- Events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`

## Test-mode verification (required before launch)

The automated suite runs against a **local mock** of the Razorpay API (`e2e/stack/gateway.mjs`). It proves our server logic but is **not** a substitute for Razorpay Test Mode. With test keys on a Preview deployment, confirm each of the following:

- [ ] Successful card/UPI test payment → order Paid, stock reduced, confirmation email sent
- [ ] Failed payment (Razorpay test failure card) → order stays unpaid, customer can retry
- [ ] Closing the payment window → coupon/points released, bag kept
- [ ] Refreshing / double-submitting verification → single order, single stock decrement
- [ ] Webhook delivery (Dashboard → Webhooks → test events) → 200 and the event is recorded in `razorpay_webhook_events`
- [ ] Full and partial refund from admin → refund rows and payment status update
- [ ] Amount shown in Razorpay equals the checkout total

## Going live

Only after the owner's authorisation:
1. Merchant KYC and settlement account are complete.
2. Policies are approved and published.
3. All test-mode checks above pass.
4. Generate Live keys and set them in Vercel **Production** only.
5. Create a live-mode webhook with a new secret.
6. Place one small real order and refund it.
