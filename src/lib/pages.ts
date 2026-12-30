import { money } from "./format";
import type { Settings } from "./catalog";

export type SitePage = { slug: string; title: string; summary: string; body: string; is_published: boolean };
export type Faq = { id: string; topic: string; question: string; answer: string };

/** Amounts that staff can put in their text. They follow Charges and rules, so a page never quotes an old price. */
export const amounts = (s: Settings): Record<string, string | null> => {
  const show = (p?: number | null) => (p == null ? null : p === 0 ? "free" : money(p));
  return {
    "standard delivery": show(s.shipping.standard_paise), "free delivery from": s.shipping.standard_paise && s.shipping.free_above_paise ? money(s.shipping.free_above_paise) : null, "express delivery": show(s.shipping.express_paise), "gift wrap": show(s.shipping.gift_wrap_paise),
    "pay on delivery charge": s.cod.enabled && s.cod.fee_paise ? money(s.cod.fee_paise) : null, "pay on delivery limit": s.cod.enabled ? money(s.cod.max_order_paise) : null,
  };
};
/** Puts today's amounts into a text. A line that needs an amount the store has switched off is left out. */
export const fill = (text: string, values: Record<string, string | null>) => text.split("\n").flatMap(line => {
  let gone = false; const out = line.replace(/\{([a-z ]+)\}/g, (whole, key: string) => { if (!(key in values)) return whole; if (values[key] === null) gone = true; return values[key] ?? ""; });
  return gone ? [] : [out];
}).join("\n");

/** The pages every store needs. Staff edits are kept in the database and win over these; removing an edit brings these back. */
export const builtIn: Record<string, Omit<SitePage, "slug" | "is_published">> = {
  about: { title: "Named after a flower that waits twelve years to bloom", summary: "Kurinji covers the hills of the south in violet once every twelve years. We borrowed the name for the feeling behind it: something small, chosen with care, worth the wait.", body: `## Things you wear can hold meaning
Personal style does not need to be loud. Sometimes it is a delicate detail, a favourite colour, or a piece chosen for a reason only you know. That is what we want Kurinji Creations to stand for.

## Room for your own ideas
Many of our pieces can be changed. If you have a colour in mind, or a design you have drawn, send it with your order and the maker will see it.

## More makers, one place
We started with our own jewellery. Now other independent makers sell their accessories here too. We check each seller and approve every product before you see it.` },
  returns: { title: "Returns and refunds", summary: "How to send something back and when the money returns.", body: `The return window is on every product page and starts on the day of delivery.

## How to return or exchange
1. Open the order in [your account](/account/orders).
2. Choose **Return or exchange** beside the item, tell us why, and add photos if it is damaged.
3. The seller approves the request and arranges collection.
4. After the seller has checked the item, your refund or replacement starts.

## What cannot be returned
- Pierced jewellery that has been worn, for hygiene.
- Pieces made to your own design or colour.
- Products marked not returnable.

If any of these arrive damaged, faulty or wrong, tell us within the same time and we will put it right.

## Refunds
Online payments go back to the card, UPI or account you used. For pay on delivery orders, our support team asks for your bank or UPI details in your support request. Refunds include your share of any coupon you used.` },
  delivery: { title: "Delivery", summary: "Charges, dates and separate parcels.", body: `We deliver across India to the PIN codes our sellers can reach. Check yours on any product page.

## Charges
- Standard: {standard delivery}
- Free on orders over {free delivery from}
- Express, where available: {express delivery}
- Pay on delivery handling: {pay on delivery charge}
- Gift wrap: {gift wrap}

## Separate parcels
Each seller packs their own items, so one order can arrive in more than one parcel. You pay for delivery once.

## Tracking
When a parcel ships, your order shows the courier, the tracking number and a link to the courier’s site when there is one. Delivery dates are estimates.` },
  privacy: { title: "Privacy", summary: "What we keep about you and why.", body: `## What we collect
- Your name, mobile number, email and addresses, to deliver orders and help you.
- Your orders, reviews, questions and support messages.
- Products you viewed, kept on your own device for suggestions.
- Search words, without your name, to improve search.

## Who sees it
- The seller of your item sees the name, phone and address needed to deliver it.
- Razorpay handles online payments. We never see or store your card number.
- Couriers get what they need to deliver.
- Supabase and Vercel host the store, and Resend sends our emails.
- If you search with a photo or use the shopping assistant, the photo or message is sent to Anthropic to answer you. It is not used to identify you.

We do not sell your details.

## Your choices
You can change your details, turn off emails or delete your account in [Profile and security](/account/security). We keep past orders for as long as tax law requires, without a link to your account.` },
  terms: { title: "Terms", summary: "The rules for buying here.", body: `## Buying
Kurinji Creations is a marketplace. Each product page names the seller, who is responsible for the product and for sending it. Prices include taxes. An order is confirmed when payment is verified, or when you place a pay on delivery order.

## If something sells out
If an item sells out while your payment is being confirmed, we cancel it and refund it in full.

## Coupons and points
Coupons and points have no cash value, follow the limits shown with them, and return to you if an unpaid order is cancelled.

## Reviews and photos
Only post reviews and photos that are honest and your own. We hide abusive or misleading content.

## Sponsored products
Sellers can pay to have products shown. These are always labelled Sponsored.` },
};
/** Built-in pages with staff edits on top, then any page staff added. */
export function mergePages(rows: SitePage[]): SitePage[] {
  const own = new Map(rows.map(r => [r.slug, r]));
  return [...Object.entries(builtIn).map(([slug, p]) => own.get(slug) ?? { slug, ...p, is_published: true }), ...rows.filter(r => !(r.slug in builtIn))];
}
