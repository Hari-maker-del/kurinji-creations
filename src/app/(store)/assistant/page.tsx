import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { aiEnabled } from "@/lib/ai";
import { Chat } from "./chat";
export const metadata: Metadata = { title: "Shopping assistant", description: "Ask for ideas or help choosing an accessory.", robots: { index: false } };
export const dynamic = "force-dynamic";
export default function Assistant() { if (!aiEnabled()) notFound(); return <div className="wrap max-w-[760px] pb-10 pt-6"><h1>Shopping assistant</h1><p className="mt-1 text-slate">An AI that searches our products for you. It can make mistakes, so check the product page. It cannot see your orders or account.</p><Chat /></div>; }
