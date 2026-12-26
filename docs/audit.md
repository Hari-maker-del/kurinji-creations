# What the repository looked like before this work

One Next.js app with a home page, shop, product page, single-shop checkout, sign-in, loyalty, an owner dashboard and eleven database migrations. Kept: the owner dashboard (now `/admin/store`), the loyalty, referral, coupon and email-event tables, the Razorpay approach (server price, signature check), all past orders, and the database project settings.

## Defects found

| # | Defect | Result now |
| --- | --- | --- |
| 1 | The confirmation page always said "checking your order" | Replaced by an order page that reads the real state |
| 2 | Migration 202611230003 silently dropped loyalty, referral and stock-log handling for paid orders | Restored in `settle_payment` |
| 3 | The migrations could not be replayed from an empty database | They replay from zero; CI does it on each run |
| 4 | Internal database functions could be called by anyone | Each function has an explicit access list, checked by a test |
| 5 | A guest could spend another person's points by knowing their phone number | Points need a signed-in, verified owner |
| 6 | The browser wrote orders straight into the database | Orders are created only by the server |
| 7 | A payment for an item that had just sold out was left unresolved | A refund record is created for finance |
| 8 | The build failed without database settings; no lockfile and no lint rules | Fixed |
| 9 | The product page's WhatsApp link had no number | Shown only when a number is set |
| 10 | Shoppers could read hidden catalogue rows | Read rules match what the shop shows |
