import { z } from "zod";
import { HttpError, json, requireStaff, route, uuid } from "@/lib/api";
import { razorpay } from "@/lib/payments/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Sends one refund. A person with the finance role starts every refund; nothing automatic calls this.
 * Claiming the row first means two clicks cannot pay twice, and the gateway gets a fixed idempotency key as well.
 */
export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const id = uuid((await params).id);
  const { user } = await requireStaff("finance");
  const b = z.object({ reference: z.string().trim().max(80).nullish() }).parse(await request.json().catch(() => ({})));
  const admin = createAdminClient();
  const { data: refund, error } = await admin.rpc("claim_refund", { p_id: id });
  if (error) throw error;
  if (!refund) throw new HttpError(409, "This refund is already being processed or is done.");
  const settle = async (ok: boolean, ref: string | null, why: string | null = null) => { const { error: e } = await admin.rpc("settle_refund", { p_id: id, p_ok: ok, p_ref: ref, p_error: why }); if (e) throw e; };
  if (refund.method === "cod" || !refund.payment_id) {
    if (!b.reference || b.reference.length < 4) { await settle(false, null, "Waiting for a bank transfer reference"); throw new HttpError(400, "Send the money by bank transfer or UPI, then enter the reference."); }
    await settle(true, b.reference);
  } else {
    if (!razorpay.configured()) { await settle(false, null, "Razorpay keys are not set"); throw new HttpError(503, "Razorpay is not connected, so the refund was not sent."); }
    try {
      const r = await razorpay.refund({ paymentId: refund.payment_id, amount: refund.amount, refundId: id });
      if (r.status === "failed") throw new Error("Razorpay could not make this refund");
      // A pending refund stays in progress until Razorpay's webhook settles it.
      if (r.status === "processed") await settle(true, r.ref); else await admin.from("refunds").update({ provider_ref: r.ref }).eq("id", id);
    } catch (e) { const why = e instanceof Error ? e.message : "Refund failed"; await settle(false, null, why); throw new HttpError(502, `The refund was not sent: ${why}`); }
  }
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "refund", entity: "refunds", entity_id: id, detail: { amount_paise: refund.amount } });
  return json({ ok: true });
});
