import { requireViewer } from "@/lib/viewer";
import { AccountNav } from "./nav";
export const metadata = { robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const v = await requireViewer("/account");
  return <div className="wrap pt-5 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-14 lg:pt-9"><AccountNav staff={v.permissions.length > 0} seller={Boolean(v.seller)} /><div className="min-w-0">{children}</div></div>;
}
