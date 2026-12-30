import { Head } from "@/components/work/ui";
import { requireViewer } from "@/lib/viewer";
import { LoginDetails } from "./form";
export const metadata = { title: "Your login" };
export default async function Account() { const v = await requireViewer("/admin/account"); if (!v.permissions.length) return null; return <><Head title="Your login" lead={`You sign in at /admin/login as ${v.user.email ?? v.user.phone}.`} /><LoginDetails name={v.name} email={v.user.email ?? ""} /></>; }
