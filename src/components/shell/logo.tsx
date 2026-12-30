import Link from "next/link";
import { brand } from "@/lib/brand";

export function Logo({ dark = false, href = "/", short = false }: { dark?: boolean; href?: string; short?: boolean }) {
  return (
    <Link href={href} className="tap shrink-0 gap-2" aria-label={`${brand.name}, home`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small inline vector */}
      <img src={dark ? "/brand/emblem-on-dark.svg" : "/brand/emblem.svg"} alt="" width={44} height={30} />
      <span className={`font-mark text-[1.4rem] leading-none tracking-[.01em] lg:text-[1.55rem] ${short ? "hidden lg:inline" : ""}`}>Kurinji<span className="hidden min-[390px]:inline"> Creations</span></span>
    </Link>
  );
}
