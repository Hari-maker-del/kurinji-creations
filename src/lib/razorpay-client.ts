"use client";
export type PayDetails = { key: string; order_id: string; amount: number; name: string; email: string; contact: string };
type Result = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Checkout = { open: () => void; on: (event: string, fn: (r: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (options: object) => Checkout } }

function load() {
  return new Promise<void>((ok, bad) => {
    if (window.Razorpay) return ok();
    const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => ok(); s.onerror = () => { s.remove(); bad(new Error("The payment page could not be loaded. Check your connection and try again.")); };
    document.head.append(s);
  });
}

/** Opens Razorpay. Resolves only after our server has verified the payment; "closed" means the shopper left the page. */
export async function pay(orderId: string, details: PayDetails): Promise<"paid" | "waiting" | "closed"> {
  await load();
  return new Promise(done => {
    let settled = false;
    const finish = (r: "paid" | "waiting" | "closed") => { if (!settled) { settled = true; done(r); } };
    new window.Razorpay!({
      key: details.key, order_id: details.order_id, amount: details.amount, currency: "INR", name: "Kurinji Creations", image: `${location.origin}/icons/icon-192.png`, theme: { color: "#1f3fa8" },
      prefill: { name: details.name, email: details.email, contact: details.contact },
      handler: async (r: Result) => {
        try { finish((await fetch("/api/payments/verify", { method: "POST", body: JSON.stringify({ order: orderId, razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature }) })).ok ? "paid" : "waiting"); }
        catch { finish("waiting"); } // The webhook still confirms it; the order page shows the true state.
      },
      modal: { ondismiss: () => finish("closed") },
    }).open();
  });
}
