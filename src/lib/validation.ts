/** Shared, dependency-free validation used by both browser forms and server routes. */

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Normalises an Indian mobile number to its 10 national digits.
 * Accepts "+91 98765 43210", "09876543210", "919876543210". Returns null when invalid.
 */
export function normalizeIndianMobile(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Indian PIN codes are six digits and never start with 0. */
export function isValidPinCode(input: unknown): input is string {
  return typeof input === "string" && /^[1-9]\d{5}$/.test(input.trim());
}

export function isValidEmail(input: unknown): input is string {
  return typeof input === "string" && input.length <= 254 && EMAIL_RE.test(input.trim());
}

export function cleanText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  // Strip control characters (except newlines/tabs) and trim.
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

export type ShippingAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  country: "IN";
};

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

export function validateShippingAddress(input: Record<string, unknown>): {
  address: ShippingAddress | null;
  errors: FieldErrors<keyof ShippingAddress>;
} {
  const errors: FieldErrors<keyof ShippingAddress> = {};
  const fullName = cleanText(input.fullName, 100);
  const phone = normalizeIndianMobile(input.phone);
  const line1 = cleanText(input.line1, 200);
  const line2 = cleanText(input.line2, 200);
  const landmark = cleanText(input.landmark, 120);
  const city = cleanText(input.city, 80);
  const state = cleanText(input.state, 80);
  const postalCode = cleanText(input.postalCode, 6);

  if (fullName.length < 2) errors.fullName = "Enter the recipient's full name.";
  if (!phone) errors.phone = "Enter a valid 10-digit Indian mobile number.";
  if (line1.length < 3) errors.line1 = "Enter the house / flat number and street.";
  if (city.length < 2) errors.city = "Enter the city or town.";
  if (!(INDIAN_STATES as readonly string[]).includes(state)) errors.state = "Select a state or union territory.";
  if (!isValidPinCode(postalCode)) errors.postalCode = "Enter a valid 6-digit PIN code.";

  if (Object.keys(errors).length > 0 || !phone) return { address: null, errors };
  return {
    address: { fullName, phone, line1, line2, landmark, city, state, postalCode, country: "IN" },
    errors,
  };
}

export function formatAddress(address: Partial<ShippingAddress> | null | undefined): string {
  if (!address) return "";
  return [
    address.line1,
    address.line2,
    address.landmark ? `Landmark: ${address.landmark}` : "",
    [address.city, address.state].filter(Boolean).join(", "),
    address.postalCode ? `PIN ${address.postalCode}` : "",
    "India",
  ]
    .filter(Boolean)
    .join("\n");
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
