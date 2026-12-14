"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SmartImage } from "@/components/product/SmartImage";

export type HeroSlide = { id: string; eyebrow: string | null; title: string; subtitle: string | null; imageUrl: string; imageAlt: string | null; linkUrl: string | null; ctaLabel: string | null };

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (slides.length < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 7000);
    return () => window.clearInterval(timer);
  }, [slides.length, paused]);
  const slide = slides[index] ?? slides[0];
  if (!slide) return null;
  return (
    <section className="ui-hero" aria-roledescription="carousel" aria-label="Highlights" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)}>
      <div className="ui-hero__copy">
        {slide.eyebrow && <span className="ui-eyebrow">{slide.eyebrow}</span>}
        {index === 0 ? <h1 className="ui-display ui-h1">{slide.title}</h1> : <h2 className="ui-display ui-h1">{slide.title}</h2>}
        {slide.subtitle && <p className="ui-lede">{slide.subtitle}</p>}
        <div className="ui-hero__actions">
          <Link href={slide.linkUrl || "/shop"} className="ui-btn">{slide.ctaLabel || "Shop the collection"}</Link>
          <Link href="/category/new-arrivals" className="ui-link">New arrivals</Link>
        </div>
        {slides.length > 1 && (
          <div className="ui-hero__dots">
            {slides.map((item, i) => (
              <button key={item.id} type="button" aria-label={`Show slide ${i + 1} of ${slides.length}`} aria-current={i === index} onClick={() => setIndex(i)} />
            ))}
          </div>
        )}
      </div>
      <div className="ui-hero__media">
        <SmartImage key={slide.id} src={slide.imageUrl} alt={slide.imageAlt || ""} fill priority={index === 0} sizes="(min-width: 960px) 55vw, 100vw" />
      </div>
    </section>
  );
}
