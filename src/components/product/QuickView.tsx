"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { CatalogProduct } from "@/lib/catalog";
import { SmartImage } from "./SmartImage";
import { BuyBox } from "./BuyBox";

export function QuickView({ product, onClose }: { product: CatalogProduct; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const image = product.images[index];

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [onClose]);

  return (
    <>
      <div className="ui-overlay" onClick={onClose} />
      <div className="ui-modal">
        <div ref={panelRef} tabIndex={-1} className="ui-modal__panel" role="dialog" aria-modal="true" aria-label={`Quick view: ${product.name}`} style={{ position: "relative" }}>
          <button type="button" className="ui-icon-btn ui-modal__close" aria-label="Close quick view" onClick={onClose}>
            <X size={20} />
          </button>
          <div className="ui-split" style={{ gap: 0, alignItems: "stretch" }}>
            <div style={{ display: "grid", gap: 8, alignContent: "start", background: "var(--c-sand)" }}>
              <div className="ui-split__media">
                {image ? <SmartImage src={image.url} alt={image.alt || product.name} fill sizes="(min-width: 900px) 480px, 100vw" /> : null}
              </div>
              {product.images.length > 1 && (
                <div className="ui-gallery__thumbs" style={{ padding: 8 }}>
                  {product.images.slice(0, 6).map((item, i) => (
                    <button key={item.url} type="button" aria-current={i === index} aria-label={`Show image ${i + 1}`} onClick={() => setIndex(i)} style={{ position: "relative" }}>
                      <SmartImage src={item.url} alt="" fill sizes="70px" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div style={{ padding: "36px 28px", display: "grid", gap: 14, alignContent: "start" }}>
              {product.category && <span className="ui-eyebrow">{product.category.name}</span>}
              <h2 className="ui-display ui-h3" style={{ fontSize: 32 }}>{product.name}</h2>
              {product.shortDescription && <p className="ui-lede" style={{ margin: 0, fontSize: 14 }}>{product.shortDescription}</p>}
              <BuyBox product={product} compact />
              <Link href={`/products/${product.slug}`} className="ui-link" onClick={onClose}>
                View full details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
