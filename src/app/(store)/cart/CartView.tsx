"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useStore } from "@/components/store/StoreProvider";
import { useProducts } from "@/components/product/useProducts";
import { SmartImage } from "@/components/product/SmartImage";
import { OrderSummary } from "@/components/cart/OrderSummary";
import { COUPON_KEY, useQuote } from "@/components/cart/useQuote";
import { formatINR } from "@/lib/format";

export function CartView() {
  const { cart, ready, setQuantity, removeFromCart, toggleWishlist, isWished } = useStore();
  const { byId, loading: productsLoading, error: productsError } = useProducts(cart.map((line) => line.productId), ready);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const { quote, error: quoteError, loading: quoteLoading } = useQuote(cart, { couponCode: coupon, enabled: ready });

  useEffect(() => {
    const saved = window.sessionStorage.getItem(COUPON_KEY);
    if (saved) {
      setCoupon(saved);
      setCouponInput(saved);
    }
  }, []);
  useEffect(() => {
    if (coupon && quote && !quote.couponError) window.sessionStorage.setItem(COUPON_KEY, coupon);
    if (!coupon || quote?.couponError) window.sessionStorage.removeItem(COUPON_KEY);
  }, [coupon, quote]);

  if (!ready || (productsLoading && cart.length > 0 && byId.size === 0)) {
    return (
      <div className="ui-two-col">
        <div style={{ display: "grid", gap: 12 }}>{[0, 1].map((i) => <div key={i} className="ui-skeleton" style={{ height: 120 }} />)}</div>
        <div className="ui-skeleton" style={{ height: 260 }} />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="ui-empty" style={{ margin: "28px 0 72px" }}>
        <ShoppingBag size={28} strokeWidth={1.4} />
        <h2>Your bag is empty</h2>
        <p>Discover pieces made to be worn, gifted and remembered.</p>
        <Link href="/shop" className="ui-btn">Start shopping</Link>
      </div>
    );
  }

  const issueFor = (productId: string, variantId: string | null) =>
    quote?.issues.find((issue) => issue.productId === productId && (issue.variantId ?? null) === variantId)?.message;
  const blocked = !quote || quote.issues.length > 0 || quoteLoading;

  return (
    <div className="ui-two-col">
      <section aria-label="Items in your bag">
        {productsError && <p className="ui-alert ui-alert--error">{productsError}</p>}
        {cart.map((line) => {
          const product = byId.get(line.productId);
          const variant = product?.variants.find((v) => v.id === line.variantId) ?? null;
          const quoteLine = quote?.lines.find((l) => l.productId === line.productId && l.variantId === line.variantId);
          const unit = quoteLine?.unitPricePaise ?? variant?.pricePaise ?? product?.pricePaise ?? 0;
          const stock = variant ? variant.stock : product?.stock ?? 0;
          const issue = issueFor(line.productId, line.variantId) ?? (product || productsLoading ? null : "This piece is no longer available.");
          const name = product?.name ?? quoteLine?.name ?? "Unavailable piece";
          return (
            <article key={`${line.productId}:${line.variantId ?? ""}`} className="ui-line">
              <Link href={product ? `/products/${product.slug}` : "/shop"} className="ui-line__img" tabIndex={-1} aria-hidden="true">
                {product?.images[0] && <SmartImage src={product.images[0].url} alt="" fill sizes="84px" />}
              </Link>
              <div>
                {product ? <Link href={`/products/${product.slug}`} className="ui-line__name">{name}</Link> : <span className="ui-line__name">{name}</span>}
                <div className="ui-line__meta">
                  {variant && <>{variant.name} · </>}
                  {formatINR(unit)} each
                </div>
                {issue && <p className="ui-line__issue" role="alert">{issue}</p>}
                <div className="ui-line__actions">
                  <div className="ui-qty ui-qty--sm" role="group" aria-label={`Quantity for ${name}`}>
                    <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity(line.productId, line.variantId, line.quantity - 1)}>
                      <Minus size={14} />
                    </button>
                    <output>{line.quantity}</output>
                    <button type="button" aria-label="Increase quantity" disabled={line.quantity >= Math.min(10, stock)} onClick={() => setQuantity(line.productId, line.variantId, line.quantity + 1)}>
                      <Plus size={14} />
                    </button>
                  </div>
                  <button type="button" className="ui-textbtn" onClick={() => removeFromCart(line.productId, line.variantId)}>Remove</button>
                  {product && !isWished(product.id) && (
                    <button
                      type="button"
                      className="ui-textbtn"
                      onClick={() => {
                        toggleWishlist(product.id, product.name);
                        removeFromCart(line.productId, line.variantId);
                      }}
                    >
                      Move to wishlist
                    </button>
                  )}
                </div>
              </div>
              <strong style={{ fontSize: 14 }}>{formatINR(unit * line.quantity)}</strong>
            </article>
          );
        })}
        <Link href="/shop" className="ui-link" style={{ marginTop: 22 }}>Continue shopping</Link>
      </section>
      <aside aria-label="Order summary">
        {quoteError ? (
          <div className="ui-summary">
            <h2>Summary</h2>
            <p className="ui-alert ui-alert--error" role="alert">{quoteError}</p>
          </div>
        ) : quote ? (
          <OrderSummary quote={quote} shippingKnown={false}>
            <form
              className="ui-coupon"
              onSubmit={(event) => {
                event.preventDefault();
                setCoupon(couponInput.trim().toUpperCase() || null);
              }}
            >
              <label htmlFor="coupon" className="ui-sr">Coupon code</label>
              <input id="coupon" className="ui-input" placeholder="Coupon code" maxLength={40} value={couponInput} onChange={(e) => setCouponInput(e.target.value)} />
              <button type="submit" className="ui-btn ui-btn--outline ui-btn--sm">Apply</button>
            </form>
            {coupon && quote.couponError && <p className="ui-field-error" role="alert">{quote.couponError}</p>}
            {coupon && !quote.couponError && quote.discountPaise > 0 && (
              <p className="ui-small" style={{ margin: 0, color: "var(--c-success)" }}>
                {coupon} applied.{" "}
                <button type="button" className="ui-textbtn" onClick={() => { setCoupon(null); setCouponInput(""); }}>Remove</button>
              </p>
            )}
            <Link href="/checkout" className="ui-btn ui-btn--block" aria-disabled={blocked} onClick={(e) => blocked && e.preventDefault()}>
              Proceed to checkout
            </Link>
            {quote.issues.length > 0 && <p className="ui-small" style={{ margin: 0 }}>Please resolve the highlighted items to continue.</p>}
          </OrderSummary>
        ) : (
          <div className="ui-skeleton" style={{ height: 260 }} />
        )}
      </aside>
    </div>
  );
}
