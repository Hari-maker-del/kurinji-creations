import Link from "next/link";
import { Logo } from "@/components/shell/logo";
export const metadata = { title: "Page not found" };
export default function NotFound() { return <main className="wrap grid min-h-[80dvh] content-center justify-items-center gap-4 py-12 text-center"><Logo /><h1 className="mt-6">We could not find that page</h1><p className="max-w-[44ch] text-slate">The link may be old, or the product may no longer be sold.</p><div className="flex flex-wrap justify-center gap-3"><Link href="/shop" className="btn btn-main">Browse products</Link><Link href="/" className="btn btn-line">Home</Link></div></main>; }
