import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/shell/logo";
import { getViewer } from "@/lib/viewer";
import { AdminLogin } from "./form";
export const metadata: Metadata = { title: { absolute: "Admin sign-in | Kurinji Creations" }, robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string; error?: string }> }) {
  const { next, mode, error } = await searchParams; const to = next && /^\/admin(?![\w-])/.test(next) && !/[\\]/.test(next) && !next.startsWith("/admin/login") ? next : "/admin";
  const v = await getViewer(); const reset = mode === "reset" && Boolean(v?.permissions.length);
  if (v?.permissions.length && !reset) redirect(to);
  return <main className="grid min-h-dvh content-start bg-ink px-[var(--gutter)] pb-10 pt-6 text-white sm:content-center">
    <div className="mx-auto w-full max-w-[420px]">
      <Logo dark />
      <div className="panel mt-6 !p-6 text-ink sm:!p-8"><AdminLogin next={to} reset={reset} failed={error === "link"} other={v && !v.permissions.length ? v.user.email ?? v.user.phone ?? "" : ""} /></div>
      <p className="mt-6 text-[#c9cfdb]">Shopping with us? <Link href="/login" className="tap text-white underline underline-offset-4">Customer sign-in</Link></p>
    </div></main>;
}
