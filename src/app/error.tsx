"use client";
import { useEffect } from "react";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="wrap grid min-h-[70dvh] content-center justify-items-center gap-4 py-12 text-center"><h1>This page did not load</h1><p className="max-w-[44ch] text-slate">It is a problem on our side. Your bag and orders are safe.</p><div className="flex gap-3"><button type="button" className="btn btn-main" onClick={reset}>Try again</button><button type="button" className="btn btn-line" onClick={() => window.location.assign("/")}>Home</button></div>{error.digest && <p className="hint">Reference {error.digest}</p>}</main>;
}
