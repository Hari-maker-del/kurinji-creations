"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { LockKeyhole, ShoppingBag } from "lucide-react";
import { useStore } from "@/components/store/StoreProvider";
import { OrderSummary } from "@/components/cart/OrderSummary";
import { COUPON_KEY, useQuote } from "@/components/cart/useQuote";
import { SmartImage } from "@/components/product/SmartImage";
import { createClient } from "@/lib/supabase/client";
import { formatINR } from "@/lib/format";
import { INDIAN_STATES, formatAddress, isValidEmail, validateShippingAddress, type ShippingAddress } from "@/lib/validation";

type Step = "contact" | "address" | "review";
const STEPS: { id: Step | "payment"; label: string }[] = [
  { id: "contact", label: "Contact" },
  { id: "address", label: "Address" },
  { id: "review", label: "Review" },
  { id: "payment", label: "Payment" },
];
type AddressForm = Omit<ShippingAddress, "country">;
type SavedAddress = AddressForm & { id: string; isDefault: boolean };
const EMPTY_ADDRESS: AddressForm = { fullName: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", postalCode: "" };
const DRAFT_KEY = "kurinji_checkout_draft_v1";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-razorpay]");
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
    script.addEventListener("error", () => resolve(false));
    if (!existing) {
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.dataset.razorpay = "true";
      document.body.appendChild(script);
    }
  });
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="ui-field">
      <span>{label}{hint && <span className="ui-hint"> {hint}</span>}</span>
      {children}
      {error && <span className="ui-field-error" role="alert">{error}</span>}
    </label>
  );
}

export function CheckoutFlow() {
  const router = useRouter();
  const { cart, ready, userId, clearCart } = useStore();
  const [step, setStep] = useState<Step>("contact");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [selectedSaved, setSelectedSaved] = useState<string | null>(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [referralCode, setReferralCode] = useState("");
  const [redeemPoints, setRedeemPoints] = useState("");
  const [note, setNote] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const checkoutToken = useRef<string>("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const pin = /^[1-9]\d{5}$/.test(address.postalCode) ? address.postalCode : null;
  const { quote, error: quoteError, loading: quoteLoading } = useQuote(cart, { couponCode: coupon, postalCode: pin, enabled: ready });

  // Restore draft, coupon and signed-in details.
  useEffect(() => {
    checkoutToken.current = crypto.randomUUID();
    try {
      const draft = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? "null");
      if (draft?.email) setEmail(draft.email);
      if (draft?.address) setAddress({ ...EMPTY_ADDRESS, ...draft.address });
    } catch {
      /* ignore malformed draft */
    }
    const savedCoupon = window.sessionStorage.getItem(COUPON_KEY);
    if (savedCoupon) {
      setCoupon(savedCoupon);
      setCouponInput(savedCoupon);
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let supabase;
    try {
      supabase = createClient();
    } catch {
      return;
    }
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail((current) => current || data.user!.email!);
    });
    void supabase
      .from("addresses")
      .select("id,full_name,phone,line1,line2,landmark,city,state,postal_code,is_default")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const rows = (data ?? []).map((row) => ({
          id: row.id as string,
          fullName: row.full_name ?? "",
          phone: row.phone ?? "",
          line1: row.line1 ?? "",
          line2: row.line2 ?? "",
          landmark: row.landmark ?? "",
          city: row.city ?? "",
          state: row.state ?? "",
          postalCode: row.postal_code ?? "",
          isDefault: Boolean(row.is_default),
        }));
        setSaved(rows);
        if (rows.length) setSaveAddress(false);
      });
  }, [userId]);

  useEffect(() => {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ email, address }));
  }, [email, address]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const pointsValue = Math.max(0, Math.floor(Number(redeemPoints) || 0));
  const currentIndex = STEPS.findIndex((s) => s.id === (paying ? "payment" : step));
  const set = (key: keyof AddressForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSelectedSaved(null);
    setAddress((a) => ({ ...a, [key]: event.target.value }));
  };

  const addressErrors = useMemo(() => validateShippingAddress({ ...address, country: "IN" }).errors as Record<string, string>, [address]);

  function goToAddress(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidEmail(email.trim())) {
      setErrors({ email: "Enter a valid email address for your order confirmation." });
      return;
    }
    setErrors({});
    setStep("address");
  }

  function goToReview(event: React.FormEvent) {
    event.preventDefault();
    if (Object.keys(addressErrors).length) {
      setErrors(addressErrors);
      return;
    }
    if (quote && !quote.serviceable) {
      setErrors({ postalCode: "We don't deliver to this PIN code yet. Please contact us for help." });
      return;
    }
    setErrors({});
    setStep("review");
  }

  function applySaved(item: SavedAddress) {
    setSelectedSaved(item.id);
    setAddress({ fullName: item.fullName, phone: item.phone, line1: item.line1, line2: item.line2, landmark: item.landmark, city: item.city, state: item.state, postalCode: item.postalCode });
  }

  async function pay() {
    if (!quote || paying) return;
    setPaying(true);
    setPayError(null);
    try {
      const loaded = await loadRazorpay();
      if (!loaded || !window.Razorpay) throw new Error("The payment window could not be loaded. Check your connection and try again.");
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          address,
          items: cart,
          checkoutToken: checkoutToken.current,
          note,
          couponCode: coupon,
          referralCode: referralCode.trim() || null,
          redeemPoints: pointsValue,
          whatsappOptIn,
          saveAddress: Boolean(userId && saveAddress && !selectedSaved),
        }),
      });
      const order = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (order.fieldErrors) {
          setErrors(order.fieldErrors);
          const addressKeys = Object.keys(order.fieldErrors).filter((key) => key in EMPTY_ADDRESS);
          if (order.fieldErrors.email) setStep("contact");
          else if (addressKeys.length) setStep("address");
        }
        if (response.status === 409 && order.orderNumber) {
          router.replace(`/order-success?order=${order.orderNumber}`);
          return;
        }
        throw new Error(order.error || "We couldn't start your payment.");
      }

      const razorpay = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.razorpayOrderId,
        name: "Kurinji Creations",
        description: `Order #${order.orderNumber}`,
        prefill: { name: address.fullName, email: email.trim(), contact: `+91${address.phone.replace(/\D/g, "").slice(-10)}` },
        notes: { order_number: String(order.orderNumber) },
        theme: { color: "#7f6140" },
        modal: {
          ondismiss: () => {
            void fetch("/api/payments/release", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: order.orderId, razorpayOrderId: order.razorpayOrderId }),
            });
            // A fresh token means a retry creates a new order with fresh reservations.
            checkoutToken.current = crypto.randomUUID();
            setPaying(false);
            setPayError("Payment was cancelled. Your bag is saved — you can try again whenever you're ready.");
          },
        },
        handler: async (payment: RazorpayResponse) => {
          setPayError(null);
          try {
            const verify = await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: order.orderId,
                razorpayOrderId: payment.razorpay_order_id,
                razorpayPaymentId: payment.razorpay_payment_id,
                razorpaySignature: payment.razorpay_signature,
              }),
            });
            const result = await verify.json().catch(() => ({}));
            clearCart();
            window.sessionStorage.removeItem(COUPON_KEY);
            window.sessionStorage.removeItem(DRAFT_KEY);
            const query = `order=${order.orderNumber}&id=${order.orderId}${verify.ok && result.success ? "" : "&pending=1"}`;
            router.replace(`/order-success?${query}`);
          } catch {
            // The webhook will still confirm a captured payment; send the customer to the status page.
            clearCart();
            router.replace(`/order-success?order=${order.orderNumber}&id=${order.orderId}&pending=1`);
          }
        },
      });
      razorpay.on("payment.failed", (event) => {
        setPayError(event.error?.description ? `Payment failed: ${event.error.description}. You can try again.` : "Payment failed. You can try again.");
      });
      razorpay.open();
    } catch (error) {
      setPaying(false);
      setPayError((error as Error).message);
    }
  }

  if (!ready) return <div className="ui-skeleton" style={{ height: 420, marginBottom: 72 }} />;
  if (cart.length === 0) {
    return (
      <div className="ui-empty" style={{ marginBottom: 72 }}>
        <ShoppingBag size={28} strokeWidth={1.4} />
        <h2>Your bag is empty</h2>
        <p>Add a piece or two before checking out.</p>
        <Link href="/shop" className="ui-btn">Continue shopping</Link>
      </div>
    );
  }

  const blockingIssue = quote?.issues[0]?.message;

  return (
    <div className="ui-two-col" style={{ paddingTop: 8 }}>
      <div>
        <ol className="ui-steps" aria-label="Checkout progress">
          {STEPS.map((s, i) => (
            <li key={s.id} data-state={i < currentIndex ? "done" : i === currentIndex ? "current" : "todo"} aria-current={i === currentIndex ? "step" : undefined}>
              {s.label}
            </li>
          ))}
        </ol>

        {step === "contact" && (
          <form className="ui-panel" onSubmit={goToAddress} noValidate>
            <h2 ref={headingRef} tabIndex={-1}>Contact details</h2>
            {!userId && (
              <p className="ui-small" style={{ margin: 0 }}>
                Have an account? <Link href="/account?next=/checkout">Sign in</Link> for saved addresses and order history — or continue as a guest.
              </p>
            )}
            <Field label="Email address" error={errors.email} hint="(for your order confirmation)">
              <input className="ui-input" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(errors.email)} />
            </Field>
            <button type="submit" className="ui-btn">Continue to address</button>
          </form>
        )}

        {step === "address" && (
          <form className="ui-panel" onSubmit={goToReview} noValidate>
            <div className="ui-panel__head">
              <h2 ref={headingRef} tabIndex={-1}>Delivery address</h2>
              <button type="button" className="ui-textbtn" onClick={() => setStep("contact")}>Back</button>
            </div>
            {saved.length > 0 && (
              <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10 }}>
                <legend className="ui-small" style={{ marginBottom: 8 }}>Saved addresses</legend>
                {saved.map((item) => (
                  <label key={item.id} className="ui-radio-card">
                    <input type="radio" name="saved-address" checked={selectedSaved === item.id} onChange={() => applySaved(item)} />
                    <span>
                      <strong>{item.fullName}</strong> · {item.phone}
                      <br />
                      <span className="ui-small" style={{ whiteSpace: "pre-line" }}>{formatAddress(item)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            <div className="ui-form-grid ui-form-grid--2">
              <Field label="Full name" error={errors.fullName}>
                <input className="ui-input" autoComplete="name" maxLength={100} value={address.fullName} onChange={set("fullName")} aria-invalid={Boolean(errors.fullName)} />
              </Field>
              <Field label="Mobile number" error={errors.phone} hint="(10 digits)">
                <input className="ui-input" inputMode="tel" autoComplete="tel-national" maxLength={14} value={address.phone} onChange={set("phone")} aria-invalid={Boolean(errors.phone)} />
              </Field>
              <div className="ui-span-2">
                <Field label="House / flat, building, street" error={errors.line1}>
                  <input className="ui-input" autoComplete="address-line1" maxLength={160} value={address.line1} onChange={set("line1")} aria-invalid={Boolean(errors.line1)} />
                </Field>
              </div>
              <div className="ui-span-2">
                <Field label="Area, locality" hint="(optional)" error={errors.line2}>
                  <input className="ui-input" autoComplete="address-line2" maxLength={160} value={address.line2} onChange={set("line2")} />
                </Field>
              </div>
              <Field label="Landmark" hint="(optional)" error={errors.landmark}>
                <input className="ui-input" maxLength={100} value={address.landmark} onChange={set("landmark")} />
              </Field>
              <Field label="PIN code" error={errors.postalCode}>
                <input className="ui-input" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={address.postalCode} onChange={set("postalCode")} aria-invalid={Boolean(errors.postalCode)} />
              </Field>
              <Field label="City / town" error={errors.city}>
                <input className="ui-input" autoComplete="address-level2" maxLength={80} value={address.city} onChange={set("city")} aria-invalid={Boolean(errors.city)} />
              </Field>
              <Field label="State" error={errors.state}>
                <select className="ui-input ui-select" autoComplete="address-level1" value={address.state} onChange={set("state")} aria-invalid={Boolean(errors.state)}>
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
                </select>
              </Field>
            </div>
            {pin && quote && !quote.serviceable && <p className="ui-alert ui-alert--error">We don&apos;t deliver to this PIN code yet. Please message us for help.</p>}
            {userId && !selectedSaved && (
              <label className="ui-check">
                <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                <span>Save this address to my account</span>
              </label>
            )}
            <button type="submit" className="ui-btn">Review order</button>
          </form>
        )}

        {step === "review" && (
          <div className="ui-panel">
            <div className="ui-panel__head">
              <h2 ref={headingRef} tabIndex={-1}>Review &amp; pay</h2>
              <button type="button" className="ui-textbtn" onClick={() => setStep("address")} disabled={paying}>Back</button>
            </div>
            <div className="ui-form-grid ui-form-grid--2">
              <div>
                <p className="ui-small" style={{ margin: "0 0 4px" }}>Contact</p>
                <p style={{ margin: 0, fontSize: 14 }}>{email}</p>
                <button type="button" className="ui-textbtn" onClick={() => setStep("contact")} disabled={paying}>Change</button>
              </div>
              <div>
                <p className="ui-small" style={{ margin: "0 0 4px" }}>Deliver to</p>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-line" }}>
                  {address.fullName} · {address.phone}
                  <br />
                  {formatAddress(address)}
                </p>
                <button type="button" className="ui-textbtn" onClick={() => setStep("address")} disabled={paying}>Change</button>
              </div>
            </div>
            {quote?.shippingEstimate && <p className="ui-small" style={{ margin: 0 }}>{quote.shippingEstimate}</p>}

            <div className="ui-form-grid ui-form-grid--2">
              <Field label="Coupon code" error={errors.couponCode || (coupon ? quote?.couponError ?? undefined : undefined)}>
                <div className="ui-coupon">
                  <input className="ui-input" maxLength={40} value={couponInput} onChange={(e) => setCouponInput(e.target.value)} disabled={paying} />
                  <button type="button" className="ui-btn ui-btn--outline ui-btn--sm" disabled={paying} onClick={() => setCoupon(couponInput.trim().toUpperCase() || null)}>Apply</button>
                </div>
              </Field>
              <Field label="Friend's referral code" hint="(optional)" error={errors.referralCode}>
                <input className="ui-input" maxLength={20} value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} disabled={paying} />
              </Field>
              <Field label="Loyalty points to redeem" hint="(optional)" error={errors.redeemPoints}>
                <input className="ui-input" type="number" inputMode="numeric" min={0} step={1} value={redeemPoints} onChange={(e) => setRedeemPoints(e.target.value)} disabled={paying} />
              </Field>
              <Field label="Order note" hint="(optional)">
                <input className="ui-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={paying} placeholder="Gift message, delivery instructions…" />
              </Field>
            </div>
            {pointsValue > 0 && <p className="ui-small" style={{ margin: 0 }}>Your points balance is checked when you pay; the final amount is shown in the payment window.</p>}
            <label className="ui-check">
              <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} />
              <span>Send me order updates on WhatsApp (optional).</span>
            </label>
            <label className="ui-check">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <span>
                I agree to the <Link href="/terms-and-conditions" target="_blank">terms</Link>, <Link href="/shipping-policy" target="_blank">shipping</Link> and{" "}
                <Link href="/return-refund-policy" target="_blank">return &amp; refund</Link> policies.
              </span>
            </label>
            {blockingIssue && <p className="ui-alert ui-alert--error" role="alert">{blockingIssue} <Link href="/cart">Update your bag</Link>.</p>}
            {payError && <p className="ui-alert ui-alert--error" role="alert">{payError}</p>}
            <button type="button" className="ui-btn ui-btn--gold ui-btn--block" onClick={pay} disabled={!accepted || paying || !quote || quoteLoading || Boolean(blockingIssue) || Boolean(coupon && quote?.couponError)}>
              <LockKeyhole size={16} /> {paying ? "Opening secure payment…" : quote ? `Pay ${formatINR(quote.totalPaise)} securely` : "Pay securely"}
            </button>
            <p className="ui-small" style={{ margin: 0, textAlign: "center" }}>Payments are processed by Razorpay. We never see or store your card or UPI details.</p>
          </div>
        )}
      </div>

      <aside aria-label="Order summary">
        <div style={{ display: "grid", gap: 14 }}>
          {quote?.lines.map((line) => (
            <div key={`${line.productId}:${line.variantId ?? ""}`} style={{ display: "grid", gridTemplateColumns: "56px 1fr auto", gap: 12, alignItems: "center", fontSize: 13 }}>
              <span className="ui-line__img" style={{ width: 56 }}>
                {line.imageUrl && <SmartImage src={line.imageUrl} alt="" fill sizes="56px" />}
              </span>
              <span>
                {line.name}
                {line.variantName && <span className="ui-small"> · {line.variantName}</span>}
                <br />
                <span className="ui-small">Qty {line.quantity}</span>
              </span>
              <strong>{formatINR(line.lineTotalPaise)}</strong>
            </div>
          ))}
          {quoteError && <p className="ui-alert ui-alert--error" role="alert">{quoteError}</p>}
          {quote ? <OrderSummary quote={quote} shippingKnown={Boolean(pin)} /> : !quoteError && <div className="ui-skeleton" style={{ height: 220 }} />}
        </div>
      </aside>
    </div>
  );
}
