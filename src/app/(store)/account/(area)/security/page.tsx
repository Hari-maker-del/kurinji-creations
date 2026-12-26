import type { Metadata } from "next";
import { requireViewer } from "@/lib/viewer";
import { SecurityForms } from "./forms";
export const metadata: Metadata = { title: "Profile and security" };
export default async function Security() {
  const v = await requireViewer("/account/security");
  return <SecurityForms name={v.name} email={v.user.email ?? ""} phone={v.user.phone_confirmed_at && v.user.phone ? `+${v.user.phone.replace(/^\+/, "")}` : ""} />;
}
