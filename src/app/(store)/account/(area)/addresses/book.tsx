"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AddressFields, Field } from "@/components/address-form";
import { Sheet } from "@/components/sheet";
import { useStore } from "@/components/store-provider";
import { errorText } from "@/lib/errors";
import { addressSchema, fieldErrors } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";
import type { Address } from "@/lib/types";
export function AddressBook({ addresses, userId }: { addresses: Address[]; userId: string }) {
  const router = useRouter(); const { toast } = useStore();
  const [edit, setEdit] = useState<Address | "new" | null>(null); const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const done = (error: unknown, text: string) => { setBusy(false); if (error) toast(errorText(error), { bad: true }); else { toast(text); setEdit(null); router.refresh(); } };
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget); const parsed = addressSchema.safeParse(Object.fromEntries(d));
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
    setErrors({}); setBusy(true); const row = { ...parsed.data, label: String(d.get("label") || "Home").slice(0, 30), is_default: d.get("is_default") === "on" || addresses.length === 0 };
    const t = createClient().from("addresses");
    done((edit === "new" ? await t.insert({ ...row, user_id: userId }) : await t.update(row).eq("id", (edit as Address).id)).error, "Address saved");
  };
  const value = edit === "new" ? undefined : edit ?? undefined;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3"><h1>Addresses</h1><button type="button" className="btn btn-main" onClick={() => { setErrors({}); setEdit("new"); }}>Add address</button></div>
    {addresses.length === 0 && <p className="mt-6 text-slate">Save an address to check out faster next time.</p>}
    <ul className="mt-4">{addresses.map(a => <li key={a.id} className="border-b py-4 first:border-t"><p className="font-semibold">{a.name}, {a.label} {a.is_default && <span className="tag ml-1">Default</span>}</p><p>{[a.line1, a.line2, a.city, a.state].filter(Boolean).join(", ")} {a.pincode}</p><p className="text-slate">{a.phone}</p>
      <div className="flex flex-wrap gap-x-6"><button type="button" className="tap link" onClick={() => { setErrors({}); setEdit(a); }}>Edit</button>{!a.is_default && <button type="button" className="tap link" onClick={async () => done((await createClient().from("addresses").update({ is_default: true }).eq("id", a.id)).error, "Default address changed")}>Make default</button>}<button type="button" className="tap link" onClick={async () => { if (confirm(`Delete the address “${a.label}”?`)) done((await createClient().from("addresses").delete().eq("id", a.id)).error, "Address deleted"); }}>Delete</button></div></li>)}</ul>
    <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === "new" ? "Add address" : "Edit address"} foot={<button form="address-form" className="btn btn-main" disabled={busy}>Save address</button>}>
      <form id="address-form" noValidate onSubmit={save} className="grid gap-4"><AddressFields value={value} errors={errors} /><Field label="Name this address" name="label" defaultValue={value?.label ?? "Home"} maxLength={30} hint="Home, work, parents" /><label className="check"><input type="checkbox" name="is_default" defaultChecked={value?.is_default} />Use this address by default</label></form></Sheet>
  </>;
}
