/** What a payment provider must offer. Razorpay is the one built; another gateway implements the same four calls. */
export type PaymentRecord = { id: string; orderRef: string; amount: number; currency: string; status: "created" | "authorized" | "captured" | "failed" | "refunded" };
export interface PaymentProvider {
  name: string;
  configured(): boolean;
  createOrder(input: { amount: number; receipt: string; orderId: string }): Promise<{ ref: string }>;
  /** Proves the browser's success message was signed by the gateway. */
  verifySignature(input: { orderRef: string; paymentId: string; signature: string }): boolean;
  /** Asks the gateway itself what happened, and captures an authorised payment. */
  getPayment(id: string): Promise<PaymentRecord>;
  refund(input: { paymentId: string; amount: number; refundId: string }): Promise<{ ref: string; status: "processed" | "pending" | "failed" }>;
}
