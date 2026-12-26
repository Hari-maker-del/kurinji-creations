import type { Metadata } from "next";
import { getLoyalty } from "@/lib/loyalty";
import { razorpay } from "@/lib/payments/razorpay";
import { getViewer } from "@/lib/viewer";
import type { Address } from "@/lib/types";
import { CheckoutView } from "./view";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Checkout() {
  const viewer = await getViewer();
  const addresses = viewer ? ((await viewer.db.from("addresses").select("*").eq("user_id", viewer.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false })).data ?? []) as Address[] : [];
  const loyalty = viewer && process.env.SUPABASE_SERVICE_ROLE_KEY ? await getLoyalty(viewer.user) : null;
  return <CheckoutView signedIn={Boolean(viewer)} email={viewer?.user.email ?? ""} phone={viewer?.user.phone?.slice(-10) ?? ""} name={viewer?.name ?? ""} addresses={addresses} points={loyalty?.points_balance ?? 0} onlinePayments={razorpay.configured()} />;
}
