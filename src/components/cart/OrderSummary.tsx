import { formatINR } from "@/lib/format";
import type { Quote } from "./useQuote";

export function OrderSummary({ quote, pointsDiscountPaise = 0, shippingKnown = true, children }: { quote: Quote; pointsDiscountPaise?: number; shippingKnown?: boolean; children?: React.ReactNode }) {
  const total = Math.max(0, quote.totalPaise - pointsDiscountPaise);
  return (
    <div className="ui-summary">
      <div className="ui-summary__row">
        <span>Subtotal</span>
        <span>{formatINR(quote.subtotalPaise)}</span>
      </div>
      {quote.discountPaise > 0 && (
        <div className="ui-summary__row ui-summary__row--saving">
          <span>Coupon {quote.couponCode}</span>
          <span>−{formatINR(quote.discountPaise)}</span>
        </div>
      )}
      {pointsDiscountPaise > 0 && (
        <div className="ui-summary__row ui-summary__row--saving">
          <span>Loyalty points</span>
          <span>−{formatINR(pointsDiscountPaise)}</span>
        </div>
      )}
      <div className="ui-summary__row">
        <span>Shipping</span>
        <span>{!shippingKnown ? "Calculated at checkout" : quote.shippingPaise === 0 ? "Free" : formatINR(quote.shippingPaise)}</span>
      </div>
      {quote.amountToFreeShippingPaise ? (
        <p className="ui-small" style={{ margin: 0 }}>Add {formatINR(quote.amountToFreeShippingPaise)} more for free shipping.</p>
      ) : null}
      <div className="ui-summary__row ui-summary__row--total">
        <span>Total</span>
        <span>{formatINR(total)}</span>
      </div>
      {children}
    </div>
  );
}
