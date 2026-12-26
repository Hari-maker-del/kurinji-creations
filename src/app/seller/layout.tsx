import type { Metadata } from "next";
import { StoreProvider } from "@/components/store-provider";
export const metadata: Metadata = { title: { default: "Seller portal", template: "%s | Seller portal" }, robots: { index: false } };
export const dynamic = "force-dynamic";
export default function Layout({ children }: { children: React.ReactNode }) { return <StoreProvider>{children}</StoreProvider>; }
