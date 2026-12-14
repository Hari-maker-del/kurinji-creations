import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { AuthPanel } from "@/components/account/AuthPanel";
import { AccountDashboard } from "@/components/account/AccountDashboard";

export const metadata: Metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string; auth_error?: string; tab?: string }> };

export default async function AccountPage({ searchParams }: Props) {
  const params = await searchParams;
  if (!isSupabaseConfigured()) {
    return (
      <div className="ui-container" style={{ padding: "64px 0" }}>
        <p className="ui-alert ui-alert--error">Accounts are temporarily unavailable.</p>
      </div>
    );
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="ui-container">
        <header className="ui-page-head" style={{ borderBottom: 0, textAlign: "center", justifyItems: "center" }}>
          <span className="ui-eyebrow">My account</span>
          <h1 className="ui-display ui-h2">Welcome to Kurinji</h1>
          <p className="ui-lede" style={{ margin: 0 }}>Sign in to track orders, save addresses and keep your wishlist across devices.</p>
        </header>
        <AuthPanel next={params.next ?? null} initialError={params.auth_error ? "Sign-in could not be completed. Please try again." : null} />
      </div>
    );
  }

  const tab = ["orders", "addresses", "profile", "rewards"].includes(params.tab ?? "") ? params.tab! : "orders";
  return (
    <div className="ui-container">
      <AccountDashboard tab={tab as "orders" | "addresses" | "profile" | "rewards"} />
    </div>
  );
}
