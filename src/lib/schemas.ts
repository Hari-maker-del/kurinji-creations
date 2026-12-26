import { z } from "zod";

const id = z.uuid({ error: "That product link is not valid." });
export const itemSchema = z.object({ product_id: id, variant_id: id.nullable().default(null), quantity: z.number().int().min(1).max(10, "You can order up to 10 of each item.") });
const code = z.string().trim().max(40).transform(v => v.toUpperCase());

export const quoteSchema = z.object({
  items: z.array(itemSchema).max(50, "Your bag is too full. Remove some items."), coupon: code.optional(), pincode: z.string().max(10).optional(),
  delivery: z.enum(["standard", "express"]).optional(), gift_wrap: z.boolean().optional(), payment_method: z.enum(["razorpay", "cod"]).optional(),
});

export const addressSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name.").max(100),
  phone: z.string().transform(v => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number.")),
  line1: z.string().trim().min(5, "Enter the house number and street.").max(200),
  line2: z.string().trim().max(200).nullish().transform(v => v || null),
  city: z.string().trim().min(2, "Enter the city or town.").max(80),
  state: z.string().trim().min(2, "Choose the state.").max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code."),
});
export const emailSchema = z.string().trim().max(254).pipe(z.email("Enter a valid email address."));

export const checkoutSchema = quoteSchema.extend({
  items: z.array(itemSchema).min(1, "Your bag is empty.").max(50), idempotency_key: z.string().min(16).max(80), payment_method: z.enum(["razorpay", "cod"]),
  address: addressSchema.extend({ email: emailSchema }), note: z.string().max(2500).optional(), gift_message: z.string().trim().max(300).optional(),
  redeem_points: z.number().int().min(0).max(1e6).optional(), referral_code: code.optional(), expected_total_paise: z.number().int(),
});

export const states = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"];

/** Field name → message, for showing errors beside inputs. */
export const fieldErrors = (error: z.ZodError) => Object.fromEntries(error.issues.map(i => [String(i.path.at(-1)), i.message]).reverse());
