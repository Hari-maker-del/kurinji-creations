"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift, MapPin, Package, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/orders/OrderProgress";
import { AddressBook } from "./AddressBook";
import { ProfileSettings } from "./ProfileSettings";

type Tab = "orders" | "addresses" | "profile" | "rewards";
export type AccountOrder = {
  id: string;
  order_number: number;
  items: { name?: string; quantity?: number }[];
  payable_paise: number;
  status: string;
  payment_status: string;
  created_at: string;
};
export type AccountProfile = { name: string; email: string | null; emailVerified: boolean; phone: string | null; marketingOptIn: boolean; providers: string[] };
type Loyalty = {
  points_balance: number;
  lifetime_points: number;
  tier: string;
  referral_code: string | null;
  ledger: { id: string; points: number; event_type: string; description: string | null; created_at: string }[];
  referrals: { id: string; created_at: string; referrer_points: number }[];
};
type AccountData = { profile: AccountProfile; orders: AccountOrder[]; loyalty: Loyalty | null };

const TABS: { id: Tab; label: string; icon: typeof Package }[] = [
  { id: "orders", label: "Orders", icon: Package },
  { id: "addresses", label: "Addresses", icon: MapPin },
  { id: "profile", label: "Profile & security", icon: UserRound },
  { id: "rewards", label: "Rewards", icon: Gift },
];

export function AccountDashboard({ tab }: { tab: Tab }) {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/account", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load your account.");
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.assign("/");
  }

  const paidOrders = data?.orders.filter((order) => order.payment_status !== "pending" || order.status !== "new") ?? [];

  return (
    <div className="ui-account">
      <nav className="ui-account__nav" aria-label="Account sections">
        {TABS.map(({ id, label }) => (
          <Link key={id} href={`/account?tab=${id}`} aria-current={tab === id ? "page" : undefined}>
            {label}
          </Link>
        ))}
        <Link href="/wishlist">Wishlist</Link>
        <button type="button" onClick={signOut}>Sign out</button>
      </nav>
      <div style={{ display: "grid", gap: 22, alignContent: "start" }}>
        <header style={{ display: "grid", gap: 6 }}>
          <span className="ui-eyebrow">My account</span>
          <h1 className="ui-display ui-h2">{data?.profile.name ? `Hello, ${data.profile.name.split(" ")[0]}` : "Hello"}</h1>
          {data?.profile.email && !data.profile.emailVerified && (
            <p className="ui-alert">Please verify your email address — check your inbox for the confirmation link.</p>
          )}
        </header>
        {error && (
          <p className="ui-alert ui-alert--error" role="alert">
            {error} <button type="button" className="ui-textbtn" onClick={() => void load()}>Try again</button>
          </p>
        )}
        {!data && !error && <div className="ui-skeleton" style={{ height: 240 }} />}

        {data && tab === "orders" && (
          <section className="ui-panel" aria-labelledby="orders-heading">
            <h2 id="orders-heading">Your orders</h2>
            {paidOrders.length === 0 ? (
              <div style={{ display: "grid", gap: 12, justifyItems: "start" }}>
                <p className="ui-small" style={{ margin: 0 }}>You haven&apos;t placed any orders yet. Orders placed with this account{data.profile.phone ? " or your verified mobile number" : ""} will appear here.</p>
                <Link href="/shop" className="ui-btn ui-btn--sm">Start shopping</Link>
              </div>
            ) : (
              <div>
                {paidOrders.map((order) => {
                  const count = order.items?.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) ?? 0;
                  return (
                    <Link key={order.id} href={`/account/orders/${order.order_number}`} className="ui-line" style={{ gridTemplateColumns: "1fr auto", textDecoration: "none", color: "inherit" }}>
                      <div>
                        <strong className="ui-line__name" style={{ fontSize: 18 }}>Order #{order.order_number}</strong>
                        <div className="ui-line__meta">
                          {formatDate(order.created_at)} · {count} item{count === 1 ? "" : "s"} · {formatINR(order.payable_paise)}
                        </div>
                      </div>
                      <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
                        <StatusBadge status={order.status} />
                        {order.payment_status !== "paid" && <StatusBadge status={order.payment_status} kind="payment" />}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {data && tab === "addresses" && <AddressBook />}
        {data && tab === "profile" && <ProfileSettings profile={data.profile} onSaved={load} />}
        {data && tab === "rewards" && (
          <section className="ui-panel" aria-labelledby="rewards-heading">
            <h2 id="rewards-heading">Rewards</h2>
            {!data.loyalty ? (
              <p className="ui-small" style={{ margin: 0 }}>
                {data.profile.phone
                  ? "You'll start earning points with your first paid order."
                  : "Rewards are linked to your mobile number. Sign in with Mobile OTP to see your points balance."}
              </p>
            ) : (
              <>
                <dl className="ui-specs" style={{ margin: 0 }}>
                  <div><dt>Points balance</dt><dd><strong>{data.loyalty.points_balance}</strong></dd></div>
                  <div><dt>Lifetime points</dt><dd>{data.loyalty.lifetime_points}</dd></div>
                  <div><dt>Tier</dt><dd style={{ textTransform: "capitalize" }}>{data.loyalty.tier}</dd></div>
                  {data.loyalty.referral_code && <div><dt>Referral code</dt><dd><code>{data.loyalty.referral_code}</code></dd></div>}
                </dl>
                {data.loyalty.ledger.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: 14, margin: "8px 0" }}>History</h3>
                    {data.loyalty.ledger.map((entry) => (
                      <div key={entry.id} className="ui-summary__row" style={{ padding: "8px 0", borderBottom: "1px solid var(--c-line)" }}>
                        <span>{entry.description || entry.event_type.replace(/_/g, " ")}<br /><span className="ui-small">{formatDate(entry.created_at)}</span></span>
                        <strong style={{ color: entry.points >= 0 ? "var(--c-success)" : "var(--c-danger)" }}>{entry.points > 0 ? "+" : ""}{entry.points}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
