import { describe, expect, it } from "vitest";
import { cleanText, isUuid, isValidEmail, isValidPinCode, normalizeIndianMobile, slugify, validateShippingAddress } from "@/lib/validation";

describe("normalizeIndianMobile", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["+91 98765 43210", "9876543210"],
    ["09876543210", "9876543210"],
    ["919876543210", "9876543210"],
  ])("accepts %s", (input, expected) => expect(normalizeIndianMobile(input)).toBe(expected));
  it.each(["12345", "5876543210", "98765432101", "", "abcdefghij"])("rejects %s", (input) =>
    expect(normalizeIndianMobile(input)).toBeNull(),
  );
  it("rejects non-strings", () => expect(normalizeIndianMobile(9876543210)).toBeNull());
});

describe("PIN, email, uuid", () => {
  it("validates PIN codes", () => {
    expect(isValidPinCode("600001")).toBe(true);
    expect(isValidPinCode("000001")).toBe(false);
    expect(isValidPinCode("60001")).toBe(false);
    expect(isValidPinCode("6000011")).toBe(false);
  });
  it("validates email", () => {
    expect(isValidEmail("a.b@example.co.in")).toBe(true);
    expect(isValidEmail("no-at.example.com")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("<x>@example.com")).toBe(false);
  });
  it("validates uuid", () => {
    expect(isUuid("00000000-0000-4000-8000-000000000000")).toBe(true);
    expect(isUuid("1; drop table")).toBe(false);
  });
});

describe("cleanText", () => {
  it("strips control characters, trims and truncates", () => {
    expect(cleanText("  he\u0000llo\u0007  ", 10)).toBe("hello");
    expect(cleanText("abcdef", 3)).toBe("abc");
    expect(cleanText(42, 3)).toBe("");
  });
});

describe("validateShippingAddress", () => {
  const valid = { fullName: "Asha Raman", phone: "+91 98765 43210", line1: "12 Lotus Street", city: "Chennai", state: "Tamil Nadu", postalCode: "600001" };
  it("returns a normalised address", () => {
    const { address, errors } = validateShippingAddress(valid);
    expect(errors).toEqual({});
    expect(address).toMatchObject({ phone: "9876543210", country: "IN", line2: "", landmark: "" });
  });
  it("reports every invalid field", () => {
    const { address, errors } = validateShippingAddress({ ...valid, phone: "123", postalCode: "0", state: "Atlantis", fullName: "A" });
    expect(address).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(["fullName", "phone", "postalCode", "state"]);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("  Temple Lakshmi Necklace! ")).toBe("temple-lakshmi-necklace");
    expect(slugify("Café Jhumka")).toBe("cafe-jhumka");
  });
});
