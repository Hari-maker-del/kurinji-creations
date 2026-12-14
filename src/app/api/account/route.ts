import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

type LoyaltyAccount = {
  id: string;
  phone: string;
  customer_name: string | null;
  email: string | null;
  points_balance: number;
  lifetime_points: number;
  tier: string;
  referral_code: string | null;
  created_at: string;
};

/**
 * Signed-in customer's profile, orders and (for phone-verified customers)
 * loyalty rewards. Works for email, Google and phone sign-ins.
 */
export async function GET() {
  try {
    const auth = await createClient();
    const {
      data: { user },
      error: authError,
    } = await auth.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Please sign in to view your account." }, { status: 401 });

    const [{ data: orders, error: orderError }, { data: profile }] = await Promise.all([
      auth.rpc("get_my_store_orders"),
      auth.from("profiles").select("full_name,phone,email,marketing_opt_in").eq("id", user.id).maybeSingle(),
    ]);
    if (orderError) return NextResponse.json({ error: "Unable to load your orders." }, { status: 500 });

    // Loyalty accounts are keyed by verified phone number only.
    let loyalty: (LoyaltyAccount & { ledger: unknown[]; referrals: unknown[] }) | null = null;
    const digits = (user.phone ?? "").replace(/[^0-9]/g, "");
    const phone = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 10 ? digits : "";
    if (phone) {
      let admin;
      try {
        admin = createAdminClient();
      } catch {
        admin = null;
      }
      if (admin) {
        const { data: account } = await admin
          .from("store_loyalty_accounts")
          .select("id,phone,customer_name,email,points_balance,lifetime_points,tier,referral_code,created_at")
          .in("phone", [phone, "91" + phone, "+91" + phone, "0" + phone])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle<LoyaltyAccount>();
        if (account) {
          const [{ data: ledger }, { data: referrals }] = await Promise.all([
            admin.from("store_loyalty_ledger").select("id,points,event_type,description,created_at").eq("account_id", account.id).order("created_at", { ascending: false }).limit(50),
            admin.from("store_referrals").select("id,referral_code,referrer_points,referred_points,created_at").eq("referrer_account_id", account.id).order("created_at", { ascending: false }).limit(50),
          ]);
          loyalty = { ...account, ledger: ledger ?? [], referrals: referrals ?? [] };
        }
      }
    }

    return NextResponse.json(
      {
        profile: {
          name: profile?.full_name ?? user.user_metadata?.full_name ?? "",
          email: user.email ?? profile?.email ?? null,
          emailVerified: Boolean(user.email_confirmed_at),
          phone: user.phone || null,
          marketingOptIn: Boolean(profile?.marketing_opt_in),
          providers: (user.app_metadata?.providers as string[] | undefined) ?? [],
        },
        orders: orders ?? [],
        loyalty,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load your account." }, { status: 500 });
  }
}
