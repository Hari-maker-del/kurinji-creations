import type { Metadata } from "next";

export const metadata: Metadata = { title: "Studio", robots: { index: false, follow: false } };
// The dashboard is per-user and must never be prerendered or cached.
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
