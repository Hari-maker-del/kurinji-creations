import { StaffForm, RemoveStaff } from "@/components/work/staff-form";
import { Head } from "@/components/work/ui";
import { day } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
import { roles } from "@/components/work/roles";
export const metadata = { title: "Staff" };
export default async function Staff() { const { db, user } = await requirePermission("*"); const { data } = await db.rpc("list_staff"); const list = (data ?? []) as { user_id: string; email: string; role: string; created_at: string }[];
  return <><Head title="Staff" lead="Each role opens only the pages it needs. The database applies the same limits." /><div className="panel"><h2 className="mb-4">Add someone</h2><StaffForm /></div><ul className="mt-5 rows">{list.map(s => <li key={s.user_id + s.role} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0 break-all"><b>{s.email}</b><span className="block text-slate">{s.role === "owner" ? "Owner" : roles.find(r => r[0] === s.role)?.[1] ?? s.role}, since {day(s.created_at)}</span></span>{s.role !== "owner" && s.user_id !== user.id && <RemoveStaff email={s.email} />}</li>)}</ul><section className="panel mt-5"><h2>What each role can do</h2><ul className="mt-2">{roles.map(([k, l, what]) => <li key={k} className="py-1"><b>{l}:</b> {what}</li>)}</ul></section></>; }
