"use client";

import { useEffect } from "react";

/** Tips anything marked data-tilt towards the mouse, or towards a finger while it presses. The CSS decides which part turns. One listener serves the whole page. */
export function Depth() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let current: HTMLElement | null = null, frame = 0;
    const rest = () => { cancelAnimationFrame(frame); for (const v of ["--rx", "--ry", "--gx", "--gy"]) current?.style.removeProperty(v); current = null; };
    const tip = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tilt]") : null;
      if (el !== current) { rest(); current = el; }
      if (!el) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect(), most = Number(el.dataset.tilt) || 7;
        const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)), y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
        el.style.setProperty("--rx", `${((.5 - y) * 2 * most).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${((x - .5) * 2 * most).toFixed(2)}deg`);
        el.style.setProperty("--gx", `${(x * 100).toFixed(0)}%`);
        el.style.setProperty("--gy", `${(y * 100).toFixed(0)}%`);
      });
    };
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") tip(e); };
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse") tip(e); };
    const up = (e: PointerEvent) => { if (e.pointerType !== "mouse") rest(); };
    const opts = { passive: true };
    document.addEventListener("pointermove", move, opts); document.addEventListener("pointerdown", down, opts);
    document.addEventListener("pointerup", up, opts); document.addEventListener("pointercancel", up, opts);
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      rest(); document.removeEventListener("pointermove", move); document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); document.documentElement.removeEventListener("pointerleave", rest);
    };
  }, []);
  return null;
}
