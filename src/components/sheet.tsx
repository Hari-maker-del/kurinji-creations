"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Native dialog: focus trap, Escape and background inertness come from the browser. */
export function Sheet({ open, onClose, title, children, foot, full = false }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; foot?: React.ReactNode; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) { el.showModal(); document.documentElement.style.overflow = "hidden"; }
    if (!open && el.open) el.close();
    if (!open) document.documentElement.style.overflow = "";
    return () => { document.documentElement.style.overflow = ""; };
  }, [open]);
  return (
    <dialog ref={ref} className={`sheet ${full ? "sheet-full" : ""}`} aria-label={title} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open && <>
        <div className="flex items-center justify-between gap-3 py-2 pl-[18px] pr-2">
          <h2 className="text-[1.25rem]">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {foot && <div className="sheet-foot">{foot}</div>}
      </>}
    </dialog>
  );
}
