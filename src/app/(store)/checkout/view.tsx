"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { AddressFields, Field } from "@/components/address-form";
import { COUPON, CouponBox } from "@/components/coupon";
import { Photo } from "@/components/photo";
import { CUSTOM, type CustomRequest } from "@/components/product/buy-box";
import { itemKey, readJson, useStore, writeJson } from "@/components/store-provider";
import { Totals } from "@/components/totals";
import { money, plural, shortDay } from "@/lib/format";
import { pay } from "@/lib/razorpay-client";
import { addressSchema, emailSchema, fieldErrors } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";
import type { Address, BagItem } from "@/lib/types";
import { useQuote } from "@/lib/use-quote";

type Props = { signedIn: boolean; email: string; phone: string; name: string; addresses: Address[]; points: number; onlinePayments: boolean };
const Choice = ({ name, checked, onChange, title, detail, right, disabled }: { name: string; checked: boolean; onChange: () => void; title: string; detail?: string; right?: string; disabled?: boolean }) => (
  <label className={`flex items-start gap-3 border-b p-4 last:border-0 ${disabled ? "text-slate" : "cursor-pointer"} has-checked:bg-[#edf1fc]`}>
    <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-sapphire" />
    <span className="min-w-0 flex-1"><span className="font-semibold">{title}</span>{detail && <span className="block text-slate">{detail}</span>}</span>{right && <span className="font-semibold tabular-nums">{right}</span>}
  </label>);

export function CheckoutView(p: Props) {
  const store = useStore();
  const router = useRouter();
  const [now, setNow] = useState<BagItem[] | null | undefined>(undefined);
  const [chosen, setChosen] = useState<string>(p.addresses[0]?.id ?? "new");
  const [pincode, setPincode] = useState(p.addresses[0]?.pincode ?? "");
  const [delivery, setDelivery] = useState<"standard" | "express">("standard");
  const [gift, setGift] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [method, setMethod] = useState<"razorpay" | "cod">(p.onlinePayments ? "razorpay" : "cod");
  const [usePoints, setUsePoints] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState("");
  const [custom, setCustom] = useState<Record<string, CustomRequest>>({});
  const form = useRef<HTMLFormElement>(null);
  const attempt = useRef<{ key: string; body: string } | null>(null);

  useEffect(() => {
    const single = new URLSearchParams(location.search).get("now") === "1";
    let items: BagItem[] | null = null;
    if (single) try { items = JSON.parse(sessionStorage.getItem("kurinji_buy_now") ?? "null"); } catch { /* fall back to the bag */ }
    setNow(items); setCoupon(localStorage.getItem(COUPON) ?? ""); setCustom(readJson(CUSTOM, {}));
    if (!p.addresses.length) setPincode(localStorage.getItem("kurinji_pincode") ?? "");
  }, [p.addresses.length]);

  const items = useMemo(() => now === undefined || !store.ready ? null : now ?? store.bag.filter(i => !i.saved), [now, store.ready, store.bag]);
  const { quote, error, loading, reload } = useQuote(items, { coupon: coupon || undefined, pincode: /^\d{6}$/.test(pincode) ? pincode : undefined, delivery, gift_wrap: gift, payment_method: method });
  useEffect(() => { if (quote && !quote.express_available) setDelivery("standard"); }, [quote]);
  useEffect(() => { if (quote && method === "cod" && !quote.cod_available && p.onlinePayments) setMethod("razorpay"); }, [quote, method, p.onlinePayments]);

  // The same rule the database applies: 10 points = ₹1, up to a fifth of the order.
  const maxPoints = quote ? Math.floor(Math.min(p.points, (quote.subtotal_paise - quote.discount_paise) / 50) / 10) * 10 : 0;
  const points = usePoints && maxPoints >= 10 ? maxPoints : 0;
  const total = (quote?.total_paise ?? 0) - points * 10;
  const address = p.addresses.find(a => a.id === chosen);
  const customFor = (quote?.lines ?? []).flatMap(l => (custom[l.product_id] ? [custom[l.product_id]] : []));

  const place = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !quote || !items) return;
    setProblem("");
    const d = new FormData(form.current!); const text = (k: string) => String(d.get(k) ?? "").trim();
    const parsed = addressSchema.extend({ email: emailSchema }).safeParse({ ...(address ?? { name: text("name"), phone: text("phone"), line1: text("line1"), line2: text("line2"), city: text("city"), state: text("state"), pincode: text("pincode") }), email: text("email") });
    if (!parsed.success) {
      const found = fieldErrors(parsed.error); setErrors(found);
      const first = form.current!.querySelector<HTMLElement>(Object.keys(found).map(k => `[name="${k}"]`).join(",")); first?.focus(); first?.scrollIntoView({ block: "center" });
      return;
    }
    setErrors({});
    const note = [text("note"), ...customFor.flatMap(c => [c.colour && `Preferred colour for ${c.name}: ${c.colour}`, (c.text || c.photo) && `Custom design for ${c.name}: ${c.text || "see photo"}`, c.photo && `Reference image: ${c.photo}`])].filter(Boolean).join("\n");
    const body = { items: items.map(({ product_id, variant_id, quantity }) => ({ product_id, variant_id, quantity })), coupon: quote.coupon ?? undefined, delivery, gift_wrap: gift, gift_message: gift ? text("gift_message") : undefined, payment_method: method, address: parsed.data, note, redeem_points: points || undefined, referral_code: text("referral") || undefined, expected_total_paise: quote.total_paise };
    // The same details reuse one order key, so a double tap or a retry can never create two orders.
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.body !== fingerprint) attempt.current = { key: crypto.randomUUID(), body: fingerprint };
    setBusy("Placing your order");
    try {
      const res = await fetch("/api/checkout", { method: "POST", body: JSON.stringify({ ...body, idempotency_key: attempt.current.key }) });
      const order = await res.json();
      if (!res.ok) { attempt.current = null; reload(); throw new Error(order.error); }
      if (d.get("save") && store.user && !address) { const { email: _email, ...rest } = parsed.data; void _email; void createClient().from("addresses").insert({ ...rest, user_id: store.user.id, is_default: p.addresses.length === 0 }).then(() => {}); }
      let state = "paid";
      if (!order.placed) { setBusy("Waiting for your payment"); state = await pay(order.id, order.pay); }
      if (state !== "closed") {
        if (now === null) store.clearBag(items); else sessionStorage.removeItem("kurinji_buy_now");
        localStorage.removeItem(COUPON);
        const rest = { ...custom }; for (const l of quote.lines) delete rest[l.product_id]; writeJson(CUSTOM, rest);
      }
      router.push(`/order/${order.id}?token=${order.token}${state === "closed" ? "" : "&placed=1"}`);
    } catch (err) { setProblem(err instanceof Error && err.message ? err.message : "Your order could not be placed. Please try again."); setBusy(""); }
  };

  if (!items || (!quote && !error)) return <div className="wrap max-w-[1100px] pt-6"><h1>Checkout</h1><div className="skeleton mt-5 h-64" /></div>;
  if (!items.length) return <div className="wrap grid justify-items-center gap-4 py-16 text-center"><h1>Your bag is empty</h1><Link href="/shop" className="btn btn-main">Start shopping</Link></div>;
  if (!quote) return <div className="wrap py-10"><h1>Checkout</h1><p className="note note-bad mt-4">{error}</p><button type="button" className="btn btn-line mt-4" onClick={reload}>Try again</button></div>;
  const canPay = method === "cod" ? quote.cod_available : p.onlinePayments;
  const days = quote.delivery;
  const block = "border-t py-6 first:border-0 first:pt-2";
  const lines = <ul>{quote.lines.map(l => <li key={itemKey(l)} className="flex gap-3 border-b py-3"><span className="relative h-[70px] w-14 shrink-0 overflow-hidden rounded bg-mist"><Photo src={l.image} alt="" sizes="56px" /></span><span className="min-w-0 flex-1"><span className="block font-medium leading-snug">{l.name}</span><span className="text-slate">{[l.variant_title, `Quantity ${l.quantity}`].filter(Boolean).join(", ")}</span></span><span className="tabular-nums">{money(l.unit_price_paise * l.quantity)}</span></li>)}</ul>;

  return (
    <form ref={form} onSubmit={place} noValidate className="wrap max-w-[1140px] pb-32 pt-5 lg:pb-12">
      <h1>Checkout</h1>
      {!p.signedIn && <p className="mt-1">Checking out as a guest. <Link className="link" href="/login?next=/checkout">Sign in</Link> to use saved addresses and points.</p>}
      {/* On phones what is being bought sits one tap away at the top; the full bill stays at the end. */}
      <details className="group/bill -mx-[var(--gutter)] mt-4 bg-mist px-[var(--gutter)] lg:hidden">
        <summary className="flex min-h-14 list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><span className="flex -space-x-3">{quote.lines.slice(0, 3).map(l => <span key={itemKey(l)} className="relative h-10 w-9 overflow-hidden rounded border-2 border-mist bg-paper"><Photo src={l.image} alt="" sizes="36px" /></span>)}</span><span className="font-medium">{plural(quote.count, "item")}</span><span className="ml-auto font-semibold tabular-nums">{money(total)}</span><ChevronDown size={20} className="transition-transform group-open/bill:rotate-180" aria-hidden /></summary>
        <div className="pb-3">{lines}</div>
      </details>
      <div className="mt-5 lg:mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_390px] lg:gap-14">
        <div>
          <section className={block}><h2 className="mb-4">Contact</h2><Field label="Email" name="email" type="email" autoComplete="email" defaultValue={p.email} error={errors.email} hint="We send your order confirmation here" /></section>
          <section className={block}><h2 className="mb-4">Delivery address</h2>
            {p.addresses.length > 0 && <div className="mb-4 rounded-lg border">{p.addresses.map(a => <Choice key={a.id} name="address" checked={chosen === a.id} onChange={() => { setChosen(a.id); setPincode(a.pincode); }} title={`${a.name}, ${a.label}`} detail={`${[a.line1, a.line2, a.city, a.state].filter(Boolean).join(", ")} ${a.pincode}. ${a.phone}`} />)}<Choice name="address" checked={chosen === "new"} onChange={() => { setChosen("new"); setPincode(""); }} title="Use a new address" /></div>}
            {!address && <><AddressFields value={{ name: p.name, phone: p.phone, pincode }} errors={errors} onPincode={setPincode} />{p.signedIn && <label className="check mt-2"><input type="checkbox" name="save" defaultChecked />Save this address to my account</label>}</>}
            {quote.problems.filter(x => x.code === "pincode").map(x => <p key={x.message} role="alert" className="note note-bad mt-3">{x.message}</p>)}
          </section>
          <section className={block}><h2 className="mb-4">Delivery</h2><div className="rounded-lg border">
            <Choice name="delivery" checked={delivery === "standard"} onChange={() => setDelivery("standard")} title="Standard" right={quote.free_above_paise && quote.subtotal_paise - quote.discount_paise >= quote.free_above_paise || !quote.standard_paise ? "Free" : money(quote.standard_paise)} detail={days.serviceable && days.min_date && days.max_date ? `Arrives ${shortDay(days.min_date)} to ${shortDay(days.max_date)}` : "Enter your PIN code to see dates"} />
            {quote.express_available && <Choice name="delivery" checked={delivery === "express"} onChange={() => setDelivery("express")} title="Express" right={money(quote.express_paise)} detail="Packed first and sent by the fastest courier available" />}</div>
            {quote.gift_wrap_price_paise != null && <><label className="check mt-3"><input type="checkbox" checked={gift} onChange={e => setGift(e.target.checked)} />Gift wrap this order{quote.gift_wrap_price_paise ? ` for ${money(quote.gift_wrap_price_paise)}` : " for free"}</label>{gift && <label className="field"><span>Message on the card (optional)</span><textarea name="gift_message" className="input" maxLength={300} /></label>}</>}
            {customFor.length > 0 && <div className="note mt-3"><b>Custom requests with this order</b><ul>{customFor.map(c => <li key={c.name}>{c.name}: {[c.colour, c.text, c.photo && "photo attached"].filter(Boolean).join(", ")}</li>)}</ul></div>}
            <details className="mt-2"><summary className="tap link">Add a note for the seller</summary><textarea name="note" aria-label="Note for the seller" className="input" maxLength={500} /></details>
          </section>
          <section className={block}><h2 className="mb-4">Coupons and rewards</h2>
            <CouponBox applied={quote.coupon} error={coupon ? quote.coupon_error : null} busy={loading} onApply={c => { setCoupon(c); localStorage.setItem(COUPON, c); }} />
            {maxPoints >= 10 && <label className="check mt-3"><input type="checkbox" checked={usePoints} onChange={e => setUsePoints(e.target.checked)} />Use {maxPoints.toLocaleString("en-IN")} reward points for {money(maxPoints * 10)} off</label>}
            <details className="mt-2"><summary className="tap link">I have a friend&rsquo;s referral code</summary><input name="referral" aria-label="Referral code" className="input uppercase" maxLength={40} autoComplete="off" /><p className="hint mt-1">For first orders. You both get points once it is paid.</p></details>
          </section>
          <section className={block}><h2 className="mb-4">Payment</h2><div className="rounded-lg border">
            <Choice name="method" checked={method === "razorpay"} onChange={() => setMethod("razorpay")} disabled={!p.onlinePayments} title="Pay online" detail={p.onlinePayments ? "UPI, cards, net banking and wallets, on Razorpay’s secure page" : "Not available right now"} />
            <Choice name="method" checked={method === "cod"} onChange={() => setMethod("cod")} disabled={!quote.cod_available} title="Pay on delivery" detail={quote.cod_available ? quote.cod_fee_setting_paise ? `A ${money(quote.cod_fee_setting_paise)} handling fee applies` : "Pay the courier when it arrives" : "Not available for this order or PIN code"} /></div>
          </section>
        </div>
        <aside className="border-t pt-6 lg:sticky lg:top-6 lg:self-start lg:border-0 lg:pt-2">
          <h2 className="mb-3"><span className="lg:hidden">Total to pay</span><span className="hidden lg:inline">Your order</span></h2>
          <div className="mb-5 hidden lg:block">{lines}</div>
          <Totals quote={quote} points={points * 10} busy={loading} />
          {quote.problems.filter(x => x.code !== "pincode").map(x => <p key={x.message} role="alert" className="note note-bad mt-3">{x.message} <Link href="/cart" className="link">Go to bag</Link></p>)}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-paper px-[var(--gutter)] pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-6 lg:border-0 lg:p-0">
            {(problem || error) && <p role="alert" className="note note-bad mb-3">{problem || error}</p>}
            <button className="btn btn-main w-full" disabled={Boolean(busy) || loading || !canPay || quote.problems.length > 0}>{busy || (method === "cod" ? `Place order, pay ${money(total)} on delivery` : `Pay ${money(total)}`)}</button>
            <p className="hint mt-2 text-center">By ordering you accept our <Link href="/help/terms" className="link">terms</Link>.</p>
          </div>
        </aside>
      </div>
    </form>
  );
}
