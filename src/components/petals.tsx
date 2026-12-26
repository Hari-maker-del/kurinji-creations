import type { LucideIcon } from "lucide-react";
import { CategoryArt } from "./category-art";

/** An icon inside a petal, for pages that have nothing to list yet. */
export function PetalIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <span className="petal grid w-24 place-items-center !bg-petal pt-3 text-sapphire-deep" aria-hidden><Icon size={34} strokeWidth={1.6} /></span>;
}

/** Three petals fanned like the logo, each with a drawing. Decoration only. */
export function PetalTrio({ slugs, className = "", tone = "!bg-petal" }: { slugs: [string, string, string]; className?: string; tone?: string }) {
  const turn = ["origin-bottom-right -rotate-[14deg] translate-x-[7%]", "z-10 mb-[9%]", "origin-bottom-left -translate-x-[7%] rotate-[14deg]"];
  return <div aria-hidden className={`grid grid-cols-[1fr_1.35fr_1fr] items-end ${className}`}>{slugs.map((slug, i) =>
    <span key={slug} className={`petal grid place-items-center pt-[14%] ${tone} ${turn[i]}`}><CategoryArt slug={slug} className="w-[56%]" /></span>)}</div>;
}

/** The kurinji flower, drawn from the same petal as everything else. */
export function KurinjiFlower({ className = "" }: { className?: string }) {
  return <svg viewBox="-100 -100 200 200" className={className} aria-hidden>
    {[36, 108, 180, 252, 324].map(a => <path key={a} transform={`rotate(${a})`} d="M0-52C13-42 20-31 20-20 20-9 10-2 0 0-10-2-20-9-20-20-20-31-13-42 0-52Z" fill="#fff" opacity=".22" />)}
    {[0, 72, 144, 216, 288].map(a => <g key={a} transform={`rotate(${a})`}><path d="M0-96C24-78 36-58 36-38 36-16 18-3 0 0-18-3-36-16-36-38-36-58-24-78 0-96Z" fill="#fff" opacity=".9" /><path d="M0-14V-66" stroke="var(--color-violet)" strokeWidth="1.6" strokeLinecap="round" /></g>)}
    <circle r="9" fill="var(--color-violet)" />
  </svg>;
}
