import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { LoginForm } from "./form";
export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const { next, error, mode } = await searchParams;
  const to = next && /^\/(?![/\\])/.test(next) ? next : "/account";
  if (await getViewer() && mode !== "reset") redirect(to);
  return <div className="wrap max-w-[480px] pb-10 pt-8"><LoginForm next={to} start={mode === "signup" || mode === "reset" ? mode : "code"} failed={error === "google"} /></div>;
}
