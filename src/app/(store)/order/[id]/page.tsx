import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OrderDetail } from "@/components/order/detail";
import { HttpError } from "@/lib/api";
import { openOrder } from "@/lib/order-access";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string; placed?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params; const { token, placed } = await searchParams;
  const viewer = await getViewer();
  try { const { order } = await openOrder(id, token); if (!token || (viewer && order.user_id === viewer.user.id && !placed)) redirect(`/account/orders/${id}`); }
  catch (e) { if (e instanceof HttpError) { if (!viewer) redirect(`/login?next=${encodeURIComponent(`/account/orders/${id}`)}`); notFound(); } throw e; }
  return <div className="wrap max-w-[1080px] pt-6"><OrderDetail id={id} token={token} signedInOwner={viewer?.user.id ?? null} justPlaced={placed === "1"} /></div>;
}
