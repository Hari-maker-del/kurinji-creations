import { PROGRESS_STEPS, type OrderStatus } from "@/lib/order-status";
import { orderStatusLabel, paymentStatusLabel } from "@/lib/format";

export function StatusBadge({ status, kind = "order" }: { status: string; kind?: "order" | "payment" }) {
  const good = ["delivered", "paid", "confirmed", "shipped", "out_for_delivery"].includes(status);
  const bad = ["cancelled", "returned", "failed", "refunded"].includes(status);
  return (
    <span className={"ui-status" + (good ? " ui-status--good" : bad ? " ui-status--bad" : "")}>
      {kind === "order" ? orderStatusLabel(status) : paymentStatusLabel(status)}
    </span>
  );
}

/** Visual fulfilment progress. Cancelled / returned orders show a badge instead. */
export function OrderProgress({ status }: { status: string }) {
  if (status === "cancelled" || status === "returned") return <StatusBadge status={status} />;
  const reached = PROGRESS_STEPS.indexOf(status as OrderStatus);
  return (
    <ol className="ui-timeline" aria-label={`Order status: ${orderStatusLabel(status)}`}>
      {PROGRESS_STEPS.map((step, index) => (
        <li key={step} data-done={index <= reached} aria-current={index === reached ? "step" : undefined}>
          {orderStatusLabel(step)}
        </li>
      ))}
    </ol>
  );
}
