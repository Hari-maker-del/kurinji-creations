# Razorpay setup — Kurinji Creations

The secure server endpoints are prepared for Razorpay Standard Checkout. The server calculates order totals from active catalogue prices, creates Razorpay orders, verifies the HMAC signature, fetches payment status and only marks an order paid when Razorpay reports it as captured.

## Vercel environment variables

Add these to the Kurinji Creations project for the required environments:

- `RAZORPAY_KEY_ID` — Razorpay Dashboard → Account & Settings → API Keys (start with Test Mode).
- `RAZORPAY_KEY_SECRET` — matching secret. Server-only.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase Project Settings → API Keys → service_role/secret key. Server-only.
- `RAZORPAY_WEBHOOK_SECRET` — the webhook secret you choose in the Razorpay Dashboard.

Do not prefix these with `NEXT_PUBLIC_`, commit their values, or share them in chat.

## Test and launch checklist

1. Generate Razorpay **Test Mode** API keys.
2. Add the three variables above in Vercel and redeploy.
3. Test successful, failed, cancelled and repeated payments.
4. Confirm only captured payments are marked Paid in the owner dashboard.
5. Configure a Razorpay webhook URL: `https://kurinji-creations.vercel.app/api/payments/webhook`.
6. Subscribe to `payment.captured`, `order.paid`, `payment.failed`, `refund.processed` and `refund.failed`, set the webhook secret in `RAZORPAY_WEBHOOK_SECRET`, and test delivery. The endpoint verifies the webhook signature and reconciles captured payments.
7. Switch to Live Mode keys only after merchant KYC, settlement details, policies, shipping/returns and test cases are complete.


## Current status

Checkout, signature checks, the webhook, retry of unpaid orders and refunds are connected in code and tested against a local stand-in. They have not run against Razorpay itself. Complete the checklist above in Test Mode before launch.
