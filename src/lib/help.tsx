import Link from "next/link";
import { whatsappLink } from "./brand";
import { money } from "./format";
import type { getSettings } from "./catalog";
type Settings = Awaited<ReturnType<typeof getSettings>>;

/** Questions shown in the help centre and given to search engines as structured data. Amounts come from the store's settings. */
export const faqs = (s: Settings): { group: string; items: [string, string][] }[] => [
  { group: "Orders", items: [
    ["Do I need an account to order?", "No. You can check out as a guest with your mobile number and email. If you later create an account and verify the same mobile number, those orders move into it."],
    ["Can I cancel an order?", "Yes, until the seller packs it. Open the order and choose Cancel item. If you paid online, the refund goes back to the same card, UPI or account."],
    ["Can I ask for a different colour or design?", "On products marked for customising, choose Request a custom version on the product page. Your request goes to the seller with the order."]] },
  { group: "Delivery", items: [
    ["How much is delivery?", `Standard delivery is ${money(s.shipping.standard_paise)}${s.shipping.free_above_paise ? `, and free on orders over ${money(s.shipping.free_above_paise)}` : ""}. Express delivery, where it is available, is ${money(s.shipping.express_paise)}.`],
    ["When will my order arrive?", "Enter your PIN code on any product page to see the expected dates. Items from different sellers can arrive in separate parcels."],
    ["How do I track my order?", "Open it from your account, or use Track an order with your order number and mobile number. Once it ships you will see the courier and tracking number."]] },
  { group: "Payment", items: [
    ["How can I pay?", `Pay online by UPI, card, net banking or wallet on Razorpay's page.${s.cod.enabled ? ` Pay on delivery is offered on many products and PIN codes, up to ${money(s.cod.max_order_paise)}.` : ""}`],
    ["Do you store my card details?", "No. Card details are entered on Razorpay's page and never reach our servers."],
    ["Money left my account but the order says unpaid. What now?", "Wait a few minutes: the order updates by itself when the bank confirms. If the order had already expired, the money is refunded in full."]] },
  { group: "Returns and refunds", items: [
    ["Can I return something?", "Each product page shows its return window. Within that time, open the order and choose Return or exchange. Some items, such as earrings that have been worn and custom pieces, cannot be returned unless they are faulty."],
    ["When do I get my refund?", "We start the refund once the seller has received and checked the item. Banks then usually take 5 to 7 working days."]] },
];

export const topics: Record<string, { title: string; summary: string; body: (s: Settings) => React.ReactNode }> = {
  returns: { title: "Returns and refunds", summary: "How to send something back and when the money returns.", body: () => <>
    <p>The return window is on every product page and starts on the day of delivery.</p>
    <h2>How to return or exchange</h2><ol><li>Open the order in <Link href="/account/orders">your account</Link>.</li><li>Choose <b>Return or exchange</b> beside the item, tell us why, and add photos if it is damaged.</li><li>The seller approves the request and arranges collection.</li><li>After the seller has checked the item, your refund or replacement starts.</li></ol>
    <h2>What cannot be returned</h2><ul><li>Pierced jewellery that has been worn, for hygiene.</li><li>Pieces made to your own design or colour.</li><li>Products marked not returnable.</li></ul><p>If any of these arrive damaged, faulty or wrong, tell us within the same time and we will put it right.</p>
    <h2>Refunds</h2><p>Online payments go back to the card, UPI or account you used. For pay on delivery orders, our support team asks for your bank or UPI details in your support request. Refunds include your share of any coupon you used.</p></> },
  delivery: { title: "Delivery", summary: "Charges, dates and separate parcels.", body: s => <>
    <p>We deliver across India to the PIN codes our sellers can reach. Check yours on any product page.</p>
    <h2>Charges</h2><ul><li>Standard: {money(s.shipping.standard_paise)}{s.shipping.free_above_paise ? `, free over ${money(s.shipping.free_above_paise)}` : ""}</li><li>Express, where available: {money(s.shipping.express_paise)}</li>{s.cod.enabled && Boolean(s.cod.fee_paise) && <li>Pay on delivery handling: {money(s.cod.fee_paise)}</li>}<li>Gift wrap: {money(s.shipping.gift_wrap_paise)}</li></ul>
    <h2>Separate parcels</h2><p>Each seller packs their own items, so one order can arrive in more than one parcel. You pay for delivery once.</p>
    <h2>Tracking</h2><p>When a parcel ships, your order shows the courier, the tracking number and a link to the courier&rsquo;s site when there is one. Delivery dates are estimates.</p></> },
  privacy: { title: "Privacy", summary: "What we keep about you and why.", body: () => <>
    <h2>What we collect</h2><ul><li>Your name, mobile number, email and addresses, to deliver orders and help you.</li><li>Your orders, reviews, questions and support messages.</li><li>Products you viewed, kept on your own device for suggestions.</li><li>Search words, without your name, to improve search.</li></ul>
    <h2>Who sees it</h2><ul><li>The seller of your item sees the name, phone and address needed to deliver it.</li><li>Razorpay handles online payments. We never see or store your card number.</li><li>Couriers get what they need to deliver.</li><li>Supabase and Vercel host the store, and Resend sends our emails.</li><li>If you search with a photo or use the shopping assistant, the photo or message is sent to Anthropic to answer you. It is not used to identify you.</li></ul><p>We do not sell your details.</p>
    <h2>Your choices</h2><p>You can change your details, turn off emails or delete your account in <Link href="/account/security">Profile and security</Link>. We keep past orders for as long as tax law requires, without a link to your account.</p></> },
  terms: { title: "Terms", summary: "The rules for buying here.", body: () => <>
    <h2>Buying</h2><p>Kurinji Creations is a marketplace. Each product page names the seller, who is responsible for the product and for sending it. Prices include taxes. An order is confirmed when payment is verified, or when you place a pay on delivery order.</p>
    <h2>If something sells out</h2><p>If an item sells out while your payment is being confirmed, we cancel it and refund it in full.</p>
    <h2>Coupons and points</h2><p>Coupons and points have no cash value, follow the limits shown with them, and return to you if an unpaid order is cancelled.</p>
    <h2>Reviews and photos</h2><p>Only post reviews and photos that are honest and your own. We hide abusive or misleading content.</p>
    <h2>Sponsored products</h2><p>Sellers can pay to have products shown. These are always labelled Sponsored.</p></> },
};
export const contact = <p className="note mt-8">Still stuck? <Link href="/account/support" className="link">Send us a message</Link> or <a className="link" href={whatsappLink()} target="_blank" rel="noreferrer">chat on WhatsApp</a>.</p>;
