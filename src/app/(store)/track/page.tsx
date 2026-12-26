import type { Metadata } from "next";
import { TrackForm } from "./form";
export const metadata: Metadata = { title: "Track an order", alternates: { canonical: "/track" } };
export default function Track() { return <div className="wrap max-w-[560px] pt-6"><h1>Track an order</h1><p className="mb-6 mt-1 text-slate">Use the order number from your confirmation email and the mobile number you gave for delivery.</p><TrackForm /></div>; }
