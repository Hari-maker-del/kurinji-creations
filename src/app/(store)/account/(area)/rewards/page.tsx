import type { Metadata } from "next";
import Link from "next/link";
import { ShareCode } from "./share";
import { getLoyalty } from "@/lib/loyalty";
import { day, money } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Rewards" };
const tiers = [["Bronze", 0], ["Silver", 500], ["Gold", 1500], ["Platinum", 3000]] as const;
export default async function Rewards() {
  const v = await requireViewer("/account/rewards"); const a = await getLoyalty(v.user);
  const how = <section className="mt-10"><h2>How points work</h2><ul className="mt-3 list-disc space-y-1.5 pl-5"><li>Earn 1 point for every ₹100 you pay after discounts.</li><li>10 points take ₹1 off. Points can cover up to a fifth of an order.</li><li>Give a friend your code. They get 50 points and you get 100 once their first order is paid.</li></ul></section>;
  if (!a) return <><h1>Rewards</h1><p className="note mt-4">{v.user.phone_confirmed_at ? "Your points start with your first paid order." : <>Points belong to your mobile number. <Link href="/account/security" className="link">Verify your number</Link> to see them.</>}</p>{how}</>;
  const admin = createAdminClient();
  const [{ data: ledger }, { data: friends }] = await Promise.all([admin.from("store_loyalty_ledger").select("id,points,description,created_at").eq("account_id", a.id).order("created_at", { ascending: false }).limit(50), admin.from("store_referrals").select("id,referrer_points,created_at").eq("referrer_account_id", a.id).order("created_at", { ascending: false }).limit(50)]);
  const at = tiers.findLastIndex(([, min]) => a.lifetime_points >= min); const up = tiers[at + 1];
  return <>
    <h1>Rewards</h1>
    <div className="mt-4 rounded-xl bg-petal p-5 sm:p-7"><p className="text-[2.6rem] font-semibold leading-none tabular-nums">{a.points_balance.toLocaleString("en-IN")}</p><p className="mt-1">points to spend, worth {money(a.points_balance * 10)}</p>
      <p className="mt-5 font-semibold">{tiers[at][0]} member</p>{up ? <><progress className="mt-2 h-2.5 w-full accent-violet" max={up[1] - tiers[at][1]} value={a.lifetime_points - tiers[at][1]} aria-label={`Progress to ${up[0]}`} /><p>{(up[1] - a.lifetime_points).toLocaleString("en-IN")} more points to reach {up[0]}</p></> : <p>This is our highest tier. Thank you.</p>}</div>
    <section className="mt-8"><h2>Invite a friend</h2><p className="mt-1">Your code is <b className="text-[1.15rem]">{a.referral_code}</b>. {friends?.length ? `${friends.length} ${friends.length === 1 ? "friend has" : "friends have"} used it, earning you ${friends.reduce((n, f) => n + f.referrer_points, 0)} points.` : "Nobody has used it yet."}</p><ShareCode code={a.referral_code} /></section>
    <section className="mt-10"><h2>Points history</h2>{ledger?.length ? <ul className="mt-2">{ledger.map(l => <li key={l.id} className="flex justify-between gap-4 border-b py-3"><span>{l.description}<span className="block text-slate">{day(l.created_at)}</span></span><b className={`tabular-nums ${l.points > 0 ? "text-leaf" : ""}`}>{l.points > 0 ? "+" : "−"}{Math.abs(l.points)}</b></li>)}</ul> : <p className="mt-2 text-slate">Nothing yet.</p>}</section>
    {how}
  </>;
}
