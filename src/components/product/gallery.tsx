"use client";

import { useRef, useState } from "react";
import { ZoomIn } from "lucide-react";
import { Photo } from "../photo";
import { Sheet } from "../sheet";

export function Gallery({ images, name }: { images: { src: string; alt: string }[]; name: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [big, setBig] = useState(false);
  const go = (i: number) => { track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" }); setAt(i); };
  if (!images.length) return <div className="relative aspect-square rounded-md bg-mist"><Photo alt={name} sizes="100vw" /></div>;
  return (
    <section aria-label="Photos" className="min-w-0 lg:sticky lg:top-[150px] lg:self-start">
      <div className="relative -mx-[var(--gutter)] lg:mx-0">
        <div ref={track} onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex snap-x snap-mandatory overflow-x-auto bg-mist [perspective:1200px] [scrollbar-width:none] lg:rounded-lg lg:shadow-[0_3px_0_#cdd4e2,0_24px_28px_-20px_rgb(16_24_58/.45)]">
          {images.map((image, i) => (
            <button type="button" key={image.src} onClick={() => { setBig(false); setZoom(true); }} className="turn relative aspect-square w-full shrink-0 snap-center lg:aspect-[5/6] lg:cursor-zoom-in" aria-label={`Open photo ${i + 1} of ${images.length}`}>
              <Photo src={image.src} alt={image.alt} sizes="(max-width: 1024px) 100vw, 680px" priority={i === 0} />
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 font-medium tabular-nums"><ZoomIn size={16} aria-hidden />{at + 1}/{images.length}</span>
      </div>
      {images.length > 1 && <div aria-hidden className="mt-3 flex justify-center gap-1.5 lg:hidden">{images.map((image, i) => <span key={image.src} className={`h-1.5 rounded-full transition-all ${i === at ? "w-5 bg-sapphire" : "w-1.5 bg-silver"}`} />)}</div>}
      {images.length > 1 && <div className="mt-3 hidden gap-2 overflow-x-auto pb-1 lg:flex">
        {images.map((image, i) => <button type="button" key={image.src} onClick={() => go(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === at ? "true" : undefined} className="relative h-[68px] w-14 shrink-0 overflow-hidden rounded border-2 border-transparent aria-[current]:border-sapphire"><Photo src={image.src} alt="" sizes="56px" /></button>)}
      </div>}
      <Sheet open={zoom} onClose={() => setZoom(false)} title={`Photo ${at + 1} of ${images.length}`} full foot={images.length > 1 ? <><button type="button" className="btn btn-line" disabled={at === 0} onClick={() => { go(at - 1); setBig(false); }}>Previous</button><button type="button" className="btn btn-line" disabled={at === images.length - 1} onClick={() => { go(at + 1); setBig(false); }}>Next</button></> : undefined}>
        <div className="h-full overflow-auto [touch-action:pan-x_pan-y_pinch-zoom]">
          <button type="button" onClick={() => setBig(b => !b)} aria-label={big ? "Zoom out" : "Zoom in"} className={`relative block ${big ? "h-[200%] w-[200%] cursor-zoom-out" : "h-full w-full cursor-zoom-in"}`}>
            <Photo src={images[at].src} alt={images[at].alt} sizes={big ? "200vw" : "100vw"} className="object-contain" />
          </button>
        </div>
      </Sheet>
    </section>
  );
}
