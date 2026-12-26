import type { Metadata } from "next";
import Link from "next/link";
import { PetalTrio } from "@/components/petals";
import { TrackForm } from "./form";
export const metadata: Metadata = { title: "Track an order", alternates: { canonical: "/track" } };
export default function Track() {
  return <div className="wrap grid items-center gap-10 pt-6 lg:grid-cols-2 lg:gap-16 lg:pt-12">
    <div className="mx-auto w-full max-w-[480px] lg:mx-0"><h1>Track an order</h1><p className="mb-6 mt-1 text-slate">Use the order number from your confirmation email and the mobile number you gave for delivery.</p><TrackForm />
      <p className="mt-5 border-t pt-4">Have an account? <Link href="/account/orders" className="link">See all your orders</Link></p></div>
    <PetalTrio slugs={["luggage-tags", "gifts", "packing-organisers"]} className="mx-auto hidden w-full max-w-[420px] lg:grid" />
  </div>;
}
