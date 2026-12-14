"use client";

import { createContext, useContext } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export const AdminContext = createContext<{ supabase: SupabaseClient; notify: (message: string) => void } | null>(null);

export function useAdmin() {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin must be used inside the admin dashboard.");
  return value;
}

/** Publishes catalogue / content changes to the cached storefront immediately. */
export async function revalidateStorefront(): Promise<void> {
  await fetch("/api/admin/revalidate", { method: "POST" }).catch(() => undefined);
}

export function SectionHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="admin-heading-row">
      <div>
        <div className="admin-eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export const rupeesToPaise = (value: string): number | null => {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : NaN;
};
export const paiseToRupees = (value: number | null | undefined): string => (value === null || value === undefined ? "" : String(value / 100));
