"use client";
import { useStore } from "@/components/store-provider";
export function ShareCode({ code }: { code: string }) {
  const { toast } = useStore();
  const share = async () => { const text = `Use my code ${code} on your first Kurinji Creations order. You get 50 points once it is paid.`; const url = `${location.origin}/shop`;
    try { if (navigator.share) await navigator.share({ title: "Kurinji Creations", text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast("Invitation copied"); } } catch { /* closed */ } };
  return <button type="button" className="btn btn-main mt-3" onClick={() => void share()}>Share your code</button>;
}
