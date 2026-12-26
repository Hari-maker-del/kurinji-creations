"use client";
import { useId } from "react";
import { states } from "@/lib/schemas";
import type { Address } from "@/lib/types";

export function Field({ label, name, error, hint, className, ...input }: { label: string; name: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <div className={`field ${className ?? ""}`}><label htmlFor={id} className="label">{label}</label><input id={id} name={name} className="input" aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined} {...input} />
    {(error || hint) && <span id={`${id}-note`} className={error ? "font-medium text-alert" : "hint"}>{error ?? hint}</span>}</div>;
}

export function AddressFields({ value, errors, onPincode }: { value?: Partial<Address>; errors: Record<string, string>; onPincode?: (pin: string) => void }) {
  return <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Full name" name="name" autoComplete="name" defaultValue={value?.name} error={errors.name} />
    <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={value?.phone} error={errors.phone} hint="For delivery updates" />
    <Field label="PIN code" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={value?.pincode} error={errors.pincode} onChange={e => { const v = e.target.value.replace(/\D/g, ""); e.target.value = v; if (v.length === 6) onPincode?.(v); }} />
    <Field label="City or town" name="city" autoComplete="address-level2" defaultValue={value?.city} error={errors.city} />
    <Field className="sm:col-span-2" label="House number and street" name="line1" autoComplete="address-line1" defaultValue={value?.line1} error={errors.line1} />
    <Field className="sm:col-span-2" label="Area or landmark (optional)" name="line2" autoComplete="address-line2" defaultValue={value?.line2 ?? ""} error={errors.line2} />
    <label className="field sm:col-span-2"><span>State</span><select name="state" className="input" autoComplete="address-level1" defaultValue={value?.state ?? ""} aria-invalid={errors.state ? true : undefined}><option value="" disabled>Choose a state</option>{states.map(s => <option key={s}>{s}</option>)}</select>{errors.state && <span className="font-medium text-alert">{errors.state}</span>}</label>
  </div>;
}
