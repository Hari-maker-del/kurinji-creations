import { Fragment, type ReactNode } from "react";

/* Line drawings for each kind of accessory, used until a category has a photo of its own.
   Every drawing sits on a 48 by 48 grid. `soft` marks the one tinted part. */
const soft = { fill: "var(--color-petal-deep)" };
const pair = (xs: number[], draw: (x: number) => ReactNode) => xs.map(x => <Fragment key={x}>{draw(x)}</Fragment>);
const flower = (r: number, cx = 24, cy = 24) => [0, 72, 144, 216, 288].map(a => <ellipse key={a} cx={cx} cy={cy - r * .72} rx={r * .36} ry={r * .56} transform={`rotate(${a} ${cx} ${cy})`} {...soft} />);
const pouch = <><path d="M8 18h32v15a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" {...soft} /><path d="M8 18c0-4 3-7 7-7h18c4 0 7 3 7 7M35 18v6" /><circle cx="35" cy="26" r="1.8" /></>;
const phone = <><rect x="14" y="5" width="20" height="38" rx="4.5" {...soft} /><rect x="17.5" y="8.5" width="8" height="8.5" rx="2.5" /><circle cx="21.5" cy="12.8" r="1.6" /></>;
const box = <><rect x="9" y="22" width="30" height="19" rx="1.5" {...soft} /><rect x="7" y="15" width="34" height="7" rx="1.5" /><path d="M24 15v26M24 15c-9 0-11-9-5-9 4 0 5 5 5 9zm0 0c9 0 11-9 5-9-4 0-5 5-5 9z" /></>;
const laptop = <><rect x="10" y="11" width="28" height="19" rx="2.5" {...soft} /><path d="M5 35h38M10 30l-3 5M38 30l3 5" /></>;
const chain = <path d="M8 8c0 17 7 28 16 28S40 25 40 8" strokeWidth="3" strokeDasharray="3.2 2.6" />;

const art = {
  earrings: pair([15, 33], x => <><path d={`M${x - 3} 10a3.4 3.4 0 1 1 3.4 3.6V17`} /><path d={`M${x} 17c8 9 8 19 0 21-8-2-8-12 0-21z`} {...soft} /><circle cx={x} cy="30" r="2.4" /></>),
  necklace: <><path d="M8 7c0 15 7 24 16 24S40 22 40 7" /><path d="M24 31l5 5.5-5 7-5-7z" {...soft} /></>,
  chain,
  bracelet: <><ellipse cx="24" cy="24" rx="17" ry="12" />{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <circle key={a} cx={(24 + 17 * Math.cos(a * Math.PI / 180)).toFixed(1)} cy={(24 + 12 * Math.sin(a * Math.PI / 180)).toFixed(1)} r="3.2" {...soft} />)}</>,
  ring: <><circle cx="24" cy="30" r="12.5" /><circle cx="24" cy="30" r="9.5" /><path d="M17 11l3.5-5h7l3.5 5-7 8z" {...soft} /><path d="M17 11h14" /></>,
  pendant: <><path d="M10 5l14 13L38 5" /><circle cx="24" cy="19" r="2" /><path d="M24 21c10 8 11 19 0 22-11-3-10-14 0-22z" {...soft} /><circle cx="24" cy="33" r="3" /></>,
  anklet: <><path d="M6 14c3 13 10 18 18 18s15-5 18-18" />{[[10.5, 24], [17, 30], [24, 32], [31, 30], [37.5, 24]].map(([x, y]) => <circle key={x} cx={x} cy={y + 4} r="2.8" {...soft} />)}</>,
  set: <><path d="M11 6c0 12 5 18 13 18S37 18 37 6" /><path d="M24 24l3.6 4-3.6 5-3.6-5z" {...soft} />{pair([11, 37], x => <path d={`M${x} 30c5 5 5 11 0 12-5-1-5-7 0-12z`} {...soft} />)}</>,
  jhumka: <><circle cx="24" cy="10" r="5" {...soft} /><path d="M24 15v5M11 33c0-8 5-13 13-13s13 5 13 13z" {...soft} /><path d="M11 33h26" />{[14, 19, 24, 29, 34].map(x => <circle key={x} cx={x} cy="37.5" r="2" />)}</>,
  watch: <><path d="M17 14l2-10h10l2 10M17 34l2 10h10l2-10" {...soft} /><circle cx="24" cy="24" r="12.5" fill="var(--color-paper)" /><path d="M24 17v7l5 3" /></>,
  sunglasses: <><path d="M4 18c6-3 14-3 18 0 1.3-.8 2.7-.8 4 0 4-3 12-3 18 0" /><path d="M5 18h17c1 9-2 14-8.5 14S5 27 5 18zM26 18h17c0 9-2 14-8.5 14S25 27 26 18z" {...soft} /></>,
  wallet: <><rect x="6" y="13" width="36" height="25" rx="3.5" {...soft} /><path d="M6 19h36" /><rect x="30" y="23" width="14" height="8" rx="3" fill="var(--color-paper)" /><circle cx="34.5" cy="27" r="1" /></>,
  belt: <><circle cx="24" cy="22" r="16" /><circle cx="24" cy="22" r="11" /><rect x="17" y="30" width="14" height="11" rx="2" fill="var(--color-petal-deep)" /><path d="M24 32v7" /></>,
  handbag: <><path d="M15 19c0-15 18-15 18 0" /><path d="M9 19h30l3 19a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" {...soft} /><rect x="20" y="19" width="8" height="6" rx="1.5" fill="var(--color-paper)" /></>,
  backpack: <><path d="M18 9c0-6 12-6 12 0" /><path d="M11 20c0-7 5-11 13-11s13 4 13 11v18a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3z" {...soft} /><path d="M16 41V30h16v11M16 34h16M18 18h12" /></>,
  cap: <><path d="M8 30c0-12 7-18 16-18s15 6 15 17z" {...soft} /><path d="M8 30c12-3 25-2 36 4-9 2-14 0-20-1-7-1-12 0-16-3zM24 12v-2M23 12c-4 5-5 10-5 17" /></>,
  hat: <><path d="M14 30c0-13 3-18 7-18 2 0 2 1.5 3 1.5S25 12 27 12c4 0 7 5 7 18z" {...soft} /><path d="M14 26c6 2 14 2 20 0" /><ellipse cx="24" cy="32" rx="20" ry="5" /></>,
  scarf: <><path d="M12 9c7 6 17 6 24 0l3 6c-9 8-21 8-30 0z" {...soft} /><path d="M17 19l-3 22h9l3-21M27 20l3 18h8l-5-20" /><path d="M14.5 37h9M29.5 34h8" /></>,
  keychain: <><circle cx="24" cy="12" r="7" /><path d="M24 19v5" /><path d="M24 24c9 6 9 16 0 18-9-2-9-12 0-18z" {...soft} /></>,
  flower: <>{flower(19)}<circle cx="24" cy="24" r="4" fill="var(--color-paper)" /></>,
  cufflinks: pair([14, 34], x => <><circle cx={x} cy="16" r="7.5" {...soft} /><circle cx={x} cy="16" r="3.5" /><path d={`M${x} 23.5v9M${x - 5} 34h10`} strokeWidth="2.6" /></>),
  comb: <><path d="M7 13h34v9H7z" {...soft} />{[9, 14, 19, 24, 29, 34, 39].map(x => <path key={x} d={`M${x} 22v14`} />)}</>,
  phone,
  screen: <><rect x="8" y="7" width="20" height="34" rx="4" /><rect x="19" y="10" width="20" height="34" rx="4" fill="var(--color-petal-deep)" fillOpacity=".85" /><path d="M24 24l6-7M25 31l9-11" /></>,
  stand: <><path d="M17 6h16l-5 28H12z" {...soft} /><path d="M9 34h22v6H9zM25 34l11 6H9" /></>,
  charger: <><rect x="13" y="16" width="22" height="18" rx="5" {...soft} /><path d="M19 16V8M29 16V8M24 34v4c0 6 12 5 12-2M25 20l-4 5.5h6L23 31" /></>,
  cable: <><path d="M14 24a10 10 0 1 1 10 10 7 7 0 1 1 7-7M10 24a14 14 0 1 1 14 14h12" /><rect x="20" y="34" width="9" height="8" rx="2" {...soft} /><path d="M36 35h5v6h-5z" /></>,
  laptop,
  briefcase: <><path d="M17 15v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" /><rect x="6" y="15" width="36" height="25" rx="3.5" {...soft} /><path d="M6 25c12 5 24 5 36 0M24 26v5" /></>,
  earbuds: <><rect x="9" y="21" width="30" height="20" rx="8" {...soft} /><path d="M9 28h30" />{pair([18, 30], x => <><circle cx={x} cy="10" r="3.5" /><path d={`M${x} 13.5V18`} strokeWidth="2.6" /></>)}</>,
  organiser: <><rect x="7" y="9" width="34" height="30" rx="3.5" {...soft} /><path d="M24 9v30M11 18h9M11 25h9M11 32h9" /><circle cx="33" cy="18" r="4" /><path d="M29 27h8v7h-8z" /></>,
  passport: <><rect x="11" y="6" width="26" height="36" rx="3" {...soft} /><circle cx="24" cy="20" r="7" /><path d="M17 20h14M24 13c-4 4-4 10 0 14 4-4 4-10 0-14zM18 34h12" /></>,
  tag: <><path d="M24 9c0-8 12-5 8 2" /><path d="M16 15l8-6 8 6v24a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3z" {...soft} /><circle cx="24" cy="16" r="2" /><path d="M20 26h8M20 31h8M20 36h5" /></>,
  suitcase: <><path d="M18 14V6h12v8M16 41v2M32 41v2" /><rect x="11" y="14" width="26" height="27" rx="3.5" {...soft} /><path d="M18 19v17M24 19v17M30 19v17" /></>,
  cube: <><path d="M7 17l5-6h24l5 6v20a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z" {...soft} /><path d="M7 17h34M17 11v6M31 11v6" /><rect x="14" y="23" width="20" height="11" rx="2" fill="var(--color-paper)" /></>,
  box,
  cake: <><path d="M10 26h28v14H10z" {...soft} /><path d="M10 30c3.5 4 6 4 9.3 0 3.5 4 6 4 9.3 0 3.5 4 6 4 9.4 0M6 40h36M17 26v-8M24 26v-8M31 26v-8" />{pair([17, 24, 31], x => <path d={`M${x} 15c-3-3 0-5 0-7 0 2 3 4 0 7z`} />)}</>,
  rings: <><circle cx="17" cy="28" r="11" /><circle cx="31" cy="28" r="11" /><path d="M12.5 11l2.5-4h4l2.5 4-4.5 5.5z" {...soft} /></>,
  hearts: <><path d="M20 38C6 28 5 14 13 13c4 0 6 3 7 5 1-2 3-5 7-5 8 1 7 15-7 25z" {...soft} /><path d="M33 13c7-4 13 3 8 11-2 4-6 7-10 10" /></>,
  named: <><path d="M5 8l11 10M43 8L32 18" /><rect x="7" y="18" width="34" height="15" rx="7.5" {...soft} /><path d="M24 30c-6-4-6-9-2.6-9 1.4 0 2.2 1 2.6 2 .4-1 1.2-2 2.6-2 3.4 0 3.4 5-2.6 9z" fill="var(--color-paper)" /><path d="M13 25.5h3.5M31.5 25.5H35" /></>,
  clip: <><path d="M6 30C10 15 26 8 42 14 38 26 24 34 6 30z" {...soft} /><path d="M6 30c10-2 22-7 32-14" /><circle cx="9" cy="29" r="1" /></>,
  band: <><path d="M9 40C5 18 13 7 24 7s19 11 15 33" /><path d="M15 39c-3-17 2-25 9-25s12 8 9 25" /><path d="M24 11c-8-8-13 0-7 3-6 5 3 10 7 1 4 9 13 4 7-1 6-3 1-11-7-3z" {...soft} /></>,
  scrunchie: <><path d={Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 2 * Math.PI, m = a - Math.PI / 12; return `${i ? `Q${(24 + 21.5 * Math.cos(m)).toFixed(1)} ${(24 + 21.5 * Math.sin(m)).toFixed(1)} ` : "M"}${(24 + 16 * Math.cos(a)).toFixed(1)} ${(24 + 16 * Math.sin(a)).toFixed(1)}`; }).join("") + "z"} {...soft} /><circle cx="24" cy="24" r="8" fill="var(--color-paper)" /></>,
  clutch: <><rect x="5" y="14" width="38" height="23" rx="3" {...soft} /><path d="M5 16l19 12 19-12" /><circle cx="24" cy="27" r="2.5" fill="var(--color-paper)" /></>,
  pouch,
} satisfies Record<string, ReactNode>;

const bySlug: Record<string, keyof typeof art> = {
  jewellery: "necklace", "fashion-accessories": "handbag", women: "earrings", men: "watch", "mobile-and-tech": "phone", travel: "suitcase", gifts: "box",
  earrings: "earrings", necklaces: "necklace", chains: "chain", bracelets: "bracelet", rings: "ring", pendants: "pendant", anklets: "anklet", "jewellery-sets": "set", "traditional-jewellery": "jhumka", "fashion-jewellery": "flower", "custom-jewellery": "named",
  watches: "watch", sunglasses: "sunglasses", wallets: "wallet", belts: "belt", handbags: "handbag", backpacks: "backpack", caps: "cap", hats: "hat", scarves: "scarf", keychains: "keychain", brooches: "flower", cufflinks: "cufflinks",
  "birthday-gifts": "cake", "anniversary-gifts": "rings", "couple-accessories": "hearts", "gift-sets": "box", "personalised-accessories": "named",
  "grooming-accessories": "comb", "phone-cases": "phone", "screen-protectors": "screen", "phone-stands": "stand", "charging-accessories": "charger", "cable-organisers": "cable", "laptop-sleeves": "laptop", "laptop-bags": "briefcase", "earbud-cases": "earbuds", "tech-organisers": "organiser",
  "passport-holders": "passport", "luggage-tags": "tag", "travel-organisers": "organiser", "travel-pouches": "pouch", "toiletry-bags": "pouch", "packing-organisers": "cube",
  "hair-clips": "clip", "hair-bands": "band", scrunchies: "scrunchie", clutches: "clutch", "makeup-pouches": "pouch",
};

/** A category added later, with no drawing of its own, gets the kurinji flower. */
export function CategoryArt({ slug, className = "" }: { slug: string; className?: string }) {
  return <svg viewBox="0 0 48 48" className={className} fill="none" stroke="var(--color-sapphire-deep)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{art[bySlug[slug] ?? "flower"]}</svg>;
}
