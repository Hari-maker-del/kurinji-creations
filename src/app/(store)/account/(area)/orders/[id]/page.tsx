import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/order/detail";
import { HttpError } from "@/lib/api";
import { openOrder } from "@/lib/order-access";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Your order" };
export default async function Order({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = await params; const v = await requireViewer(`/account/orders/${id}`);
  try { await openOrder(id); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  return <OrderDetail id={id} signedInOwner={v.user.id} justPlaced={(await searchParams).placed === "1"} />;
}
