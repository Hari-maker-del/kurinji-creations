# Master feature checklist

- **Tested**: built, and an automated test ran the journey on the local stack (real Postgres and sign-in; Razorpay replaced by a stand-in)
- **Built**: works in code and its page was opened by a test, but the journey itself has no automated test
- **Needs setup**: built, and needs an account, key or decision from the owner
- **Partly**: some of what was asked is missing; the note says what
- **Not built**

Nothing here has run against the live Supabase project or live Razorpay.

## Brand

| Feature | State | Note |
| --- | --- | --- |
| Logo, icons, colours, type, controls | Built | |
| Email and invoice branding | Built | |
| Dark mode | Not built | Left out so product colours stay accurate |
| Promotional templates | Partly | Home banners from admin; no social media templates |

## Store

| Feature | State | Note |
| --- | --- | --- |
| Home page managed from admin | Built | Banners, product rows, announcement |
| Menu, header, bottom navigation | Tested | |
| Search: suggestions, spelling mistakes | Tested | |
| Search: recent, trending, synonyms, voice | Built | Voice depends on the browser |
| Photo search | Needs setup | Claude API key |
| Filters, sorting, grid and list | Tested | |
| Product page: gallery, options, PIN check, related items, sticky buy bar | Tested | PIN check and related items: built |
| Reviews and questions | Tested | Reviews need a delivered order; questions: built |
| Compare, wishlists, sharing | Tested | Sharing: built |
| Back-in-stock and price alerts | Built | In-app only |
| Bag: saves to account, merges on sign-in | Tested | |
| Guest checkout, coupon, online payment, pay on delivery | Tested | Live payment needs Razorpay keys |
| Razorpay | Needs setup | |
| Cashfree, PayU | Not built | The payment interface allows a second gateway |
| Orders, tracking, cancel, return, exchange, invoice | Tested | Exchange: built. The seller types courier updates |
| Password sign-in | Tested | |
| Mobile OTP, Google sign-in, password reset | Needs setup | SMS provider, Google client, email sender |
| Addresses, rewards, referrals, notifications, security | Built | |
| Help centre, support requests | Tested | Terms and privacy text needs a legal check |
| Gift cards | Not built | |
| Installable web app | Built | |
| Push notices, WhatsApp and SMS updates | Not built | |

## Sellers

| Feature | State | Note |
| --- | --- | --- |
| Application with documents, review, approval | Tested | PAN and GSTIN are checked for format only |
| Add product with photos and options, approval | Tested | |
| CSV upload | Tested | Text only; photos are added after |
| Stock changes with reasons | Tested | |
| Pack, ship, deliver, packing slip | Tested | |
| Returns | Tested | |
| Several pickup places | Partly | Places can be chosen for a parcel; stock is not counted for each place |
| Coupons, sponsored products | Built | Database rules tested; sponsored items are labelled |
| Payout ledger | Tested | Bank transfer is made by hand and recorded |
| Reports | Built | |
| Draft listing from a photo | Needs setup | Claude API key |

## Admin

| Feature | State | Note |
| --- | --- | --- |
| Product and seller approval | Tested | |
| Commission, pausing a shop | Tested | Pausing: built |
| Orders, returns | Tested | |
| Refunds | Tested | |
| Categories, brands, home page | Built | |
| Coupons, delivery areas, charges | Tested | |
| Customers, blocking | Built | |
| Support desk, review checks | Built | |
| Staff roles | Tested | |
| Reports, searches, synonyms, payouts | Built | |
| Activity record | Built | |
| Tax exports | Partly | CSV of delivered items with GST; no GSTR, TCS or TDS filing |
| Earlier admin | Built | Kept at `/admin/store` for the owner |

## Delivery

| Feature | State | Note |
| --- | --- | --- |
| Areas and days by PIN code | Tested | |
| Any courier with a typed tracking number | Tested | |
| Live courier booking, labels and tracking | Not built | Needs a Shiprocket or Delhivery business account |

## AI

| Feature | State | Note |
| --- | --- | --- |
| Shopping assistant, photo search, listing drafts | Needs setup | Wiring checked with a stand-in reply, never with the real model |
| Fraud scoring, demand forecasts, chat for sellers | Not built | |

## Quality

| Feature | State | Note |
| --- | --- | --- |
| Access rules, payment signature, stock and refund rules | Tested | |
| No sideways scroll at 10 widths, 320 to 1440 | Tested | Chromium only |
| Accessibility (automatic WCAG 2.2 AA rules) | Tested | 20 main pages; no screen reader test yet |
| Search engine data, sitemap | Built | |
| Load, security and real-device testing by people | Not built | Do before launch |
| CI | Built | Runs on the first pull request |
| Native phone apps | Not built | |
