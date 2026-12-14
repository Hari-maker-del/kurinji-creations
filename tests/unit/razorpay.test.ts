import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRazorpayConfig, isLiveKey, verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/server/razorpay";

const secret = "unit_test_secret";
const sign = (data: string) => createHmac("sha256", secret).update(data).digest("hex");

describe("verifyCheckoutSignature", () => {
  it("accepts the correct HMAC of order_id|payment_id", () => {
    expect(verifyCheckoutSignature("order_A", "pay_B", sign("order_A|pay_B"), secret)).toBe(true);
  });
  it("rejects swapped ids, wrong secret, malformed and empty signatures", () => {
    expect(verifyCheckoutSignature("order_A", "pay_C", sign("order_A|pay_B"), secret)).toBe(false);
    expect(verifyCheckoutSignature("order_A", "pay_B", sign("order_A|pay_B"), "other")).toBe(false);
    expect(verifyCheckoutSignature("order_A", "pay_B", "zz", secret)).toBe(false);
    expect(verifyCheckoutSignature("order_A", "pay_B", "", secret)).toBe(false);
  });
});

describe("verifyWebhookSignature", () => {
  it("verifies the raw body exactly", () => {
    const body = '{"event":"payment.captured"}';
    expect(verifyWebhookSignature(body, sign(body), secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sign(body), secret)).toBe(false);
  });
});

describe("getRazorpayConfig", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("returns null without credentials", () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect(getRazorpayConfig()).toBeNull();
  });
  it("honours the test API override only for test keys", () => {
    vi.stubEnv("RAZORPAY_KEY_SECRET", "s");
    vi.stubEnv("RAZORPAY_API_BASE", "http://localhost:1/razorpay/");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_x");
    expect(getRazorpayConfig()?.apiBase).toBe("http://localhost:1/razorpay");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_x");
    expect(getRazorpayConfig()?.apiBase).toBe("https://api.razorpay.com");
    expect(isLiveKey("rzp_live_x")).toBe(true);
  });
});
