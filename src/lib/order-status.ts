export const ORDER_STATUSES = ["new", "confirmed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled", "returned"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Forward-only fulfilment lifecycle. Cancellation is handled separately (restocks inventory). */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

/** Customer-facing progress steps. */
export const PROGRESS_STEPS: OrderStatus[] = ["confirmed", "processing", "shipped", "out_for_delivery", "delivered"];
