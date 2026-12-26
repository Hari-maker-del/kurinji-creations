import type { Metadata } from "next";
import { requireViewer } from "@/lib/viewer";
import type { Address } from "@/lib/types";
import { AddressBook } from "./book";
export const metadata: Metadata = { title: "Addresses" };
export default async function Addresses() {
  const v = await requireViewer("/account/addresses");
  const { data } = await v.db.from("addresses").select("*").eq("user_id", v.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false });
  return <AddressBook addresses={(data ?? []) as Address[]} userId={v.user.id} />;
}
