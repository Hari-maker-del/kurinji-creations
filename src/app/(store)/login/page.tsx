import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { PetalTrio } from "@/components/petals";
import { LoginForm } from "./form";
export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const { next, error, mode } = await searchParams;
  const to = next && /^\/(?![/\\])/.test(next) ? next : "/account";
  if (await getViewer() && mode !== "reset") redirect(to);
  return <div className="wrap grid pb-10 pt-6 lg:grid-cols-2 lg:gap-16 lg:pt-10">
    <aside className="hidden flex-col justify-between rounded-lg bg-ink p-10 text-white lg:flex">
      <PetalTrio slugs={["rings", "necklaces", "watches"]} tone="!bg-mist" className="mx-auto w-full max-w-[380px]" />
      <div className="mt-10"><h2>One account for everything you order</h2><p className="mt-2 max-w-[44ch] text-[#c9cfdb]">Your bag and wishlist follow you to any device. You can track, cancel and return orders, and earn points on what you buy.</p></div>
    </aside>
    <div className="mx-auto w-full max-w-[440px] lg:py-8"><LoginForm next={to} start={mode === "signup" || mode === "reset" ? mode : "code"} failed={error === "google"} /></div>
  </div>;
}
