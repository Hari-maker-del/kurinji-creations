import { createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { parseCsv, readImport, toCsv } from "@/lib/csv";
import { parseFilters } from "@/lib/filters";
import { money, percentOff, plural } from "@/lib/format";
import { hmacMatches, razorpay } from "@/lib/payments/razorpay";
import { addressSchema, checkoutSchema, fieldErrors, itemSchema } from "@/lib/schemas";

const id = "3f0c1a52-9a55-4a35-9d4d-0d5b7e1c1a11"; const address = { name: "Meena", phone: "+91 93450 00001", line1: "12 Race Course", city: "Erode", state: "Tamil Nadu", pincode: "638001" };
test("money shows paise only when there are any", () => { expect(money(49900)).toBe("₹499"); expect(money(12345678)).toBe("₹1,23,456.78"); expect(money(null)).toBe("₹0"); expect(percentOff(75, 100)).toBe(25); expect(percentOff(100, 0)).toBe(0); expect(plural(1, "item")).toBe("1 item"); expect(plural(2, "item")).toBe("2 items"); });
test("payment signatures must match exactly", () => {
  const good = createHmac("sha256", "k").update("order_1|pay_1").digest("hex"); expect(hmacMatches("k", "order_1|pay_1", good)).toBe(true);
  for (const bad of ["", "zz", "a".repeat(64), good.slice(0, 63)]) expect(hmacMatches("k", "order_1|pay_1", bad)).toBe(false); expect(hmacMatches("", "order_1|pay_1", good)).toBe(false); expect(hmacMatches("k", "order_2|pay_1", good)).toBe(false);
  delete process.env.RAZORPAY_KEY_SECRET; expect(razorpay.verifySignature({ orderRef: "a", paymentId: "b", signature: good })).toBe(false);
});
test("addresses accept common phone formats and refuse bad ones", () => {
  expect(addressSchema.parse(address).phone).toBe("9345000001"); expect(addressSchema.parse({ ...address, phone: "09345000001" }).phone).toBe("9345000001");
  const r = addressSchema.safeParse({ ...address, phone: "12345", pincode: "038001", name: " " }); expect(r.success).toBe(false); expect(Object.keys(fieldErrors(r.error!)).sort()).toEqual(["name", "phone", "pincode"]);
});
test("a bag line cannot carry a price, a fraction or a negative amount", () => {
  expect(itemSchema.parse({ product_id: id, quantity: 1, unit_price_paise: 1 })).toEqual({ product_id: id, variant_id: null, quantity: 1 });
  for (const quantity of [0, -1, 1.5, 11]) expect(itemSchema.safeParse({ product_id: id, quantity }).success).toBe(false);
  expect(checkoutSchema.safeParse({ items: [], idempotency_key: "x".repeat(20), payment_method: "cod", address: { ...address, email: "a@b.co" }, expected_total_paise: 1 }).success).toBe(false);
});
test("list filters ignore anything odd", () => {
  const { filters, page } = parseFilters({ min: "100", max: "abc", brand: "a, b,", sort: "drop table", page: "-4", rating: "9" }); expect(page).toBe(1);
  expect(filters).toMatchObject({ min: 10000, brand: ["a", "b"], sort: "relevance", offset: 0 }); expect(filters).not.toHaveProperty("max"); expect(filters).not.toHaveProperty("rating");
});
test("CSV reads quotes, commas, line breaks and Windows files", () => { expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\n')).toEqual([["a", "b"], ['x, "y"', "1\n2"]]); });
test("CSV export cannot carry a formula", () => { expect(toCsv([["=HYPERLINK(1)", -5, "a,b", '"']])).toBe(`'=HYPERLINK(1),-5,"a,b",""""`); });
test("product import explains each problem and converts rupees", () => {
  const cats = [{ id, name: "Earrings", slug: "earrings" }]; expect(readImport("name,price\nx,1", cats).error).toMatch(/category, stock/); expect(readImport("", cats).error).toBeTruthy();
  const { rows } = readImport('name,category,price,mrp,stock,sku\nStuds,earrings,"₹1,299.50",1500,3,A\nHoops,Earrings,200,100,1.5,A', cats);
  expect(rows[0]).toMatchObject({ errors: [], row: { price_paise: 129950, compare_at_price_paise: 150000, stock_quantity: 3, category_id: id } }); expect(rows[1].line).toBe(3); expect(rows[1].errors).toHaveLength(3);
});
