"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" className="ui-btn ui-btn--outline ui-btn--sm ui-no-print" onClick={() => window.print()}>
      <Printer size={15} /> {label}
    </button>
  );
}
