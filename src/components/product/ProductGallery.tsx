"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { CatalogImage } from "@/lib/catalog";
import { SmartImage } from "./SmartImage";

export function ProductGallery({ images, name }: { images: CatalogImage[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const count = images.length;
  const image = images[index];
  const step = (delta: number) => setIndex((i) => (i + delta + count) % count);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight") setIndex((i) => (i + 1) % count);
      if (event.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, count]);

  if (!image) {
    return <div className="ui-gallery__main" style={{ display: "grid", placeItems: "center", cursor: "default" }}><span className="ui-small">Image coming soon</span></div>;
  }

  return (
    <div className="ui-gallery">
      <button
        type="button"
        className={"ui-gallery__main" + (zoom ? " is-zoomed" : "")}
        aria-label={`Open image ${index + 1} of ${count} full screen`}
        onClick={() => setLightbox(true)}
        onMouseMove={(event) => {
          if (window.matchMedia("(hover: none)").matches) return;
          const rect = event.currentTarget.getBoundingClientRect();
          setZoom({ x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
      >
        <SmartImage
          src={image.url}
          alt={image.alt || `${name} — image ${index + 1}`}
          fill
          priority
          sizes="(min-width: 960px) 55vw, 100vw"
          style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />
      </button>
      {count > 1 && (
        <div className="ui-gallery__thumbs">
          {images.map((item, i) => (
            <button key={item.url + i} type="button" aria-current={i === index} aria-label={`Show image ${i + 1}`} onClick={() => setIndex(i)} style={{ position: "relative" }}>
              <SmartImage src={item.url} alt="" fill sizes="76px" />
            </button>
          ))}
        </div>
      )}
      {lightbox && (
        <div className="ui-lightbox" role="dialog" aria-modal="true" aria-label={`${name} images`} onClick={(e) => e.target === e.currentTarget && setLightbox(false)}>
          <SmartImage src={image.url} alt={image.alt || name} width={1100} height={1375} sizes="96vw" />
          <button type="button" className="ui-icon-btn ui-lightbox__close" aria-label="Close" onClick={() => setLightbox(false)} autoFocus>
            <X size={24} />
          </button>
          {count > 1 && (
            <>
              <button type="button" className="ui-icon-btn ui-lightbox__nav" style={{ left: 12 }} aria-label="Previous image" onClick={() => step(-1)}>
                <ChevronLeft size={24} />
              </button>
              <button type="button" className="ui-icon-btn ui-lightbox__nav" style={{ right: 12 }} aria-label="Next image" onClick={() => step(1)}>
                <ChevronRight size={24} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
