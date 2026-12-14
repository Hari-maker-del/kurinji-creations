// Test-only credentials for the local end-to-end stack. Nothing here is a real secret.
import { createHmac } from "node:crypto";

export const JWT_SECRET = "kc-e2e-local-jwt-secret-not-for-production-use";
export const RAZORPAY_TEST_SECRET = "kc_e2e_razorpay_secret";
export const RAZORPAY_WEBHOOK_SECRET = "kc_e2e_webhook_secret";
export const GATEWAY_PORT = 54321;
export const POSTGREST_PORT = 54330;
export const APP_PORT = 3210;

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
export function signJwt(payload) {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ iss: "kc-e2e", iat: 1700000000, exp: 4102444800, ...payload });
  const sig = createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

export const ANON_KEY = signJwt({ role: "anon" });
export const SERVICE_KEY = signJwt({ role: "service_role" });

export const appEnv = {
  NEXT_PUBLIC_SITE_URL: `http://localhost:${APP_PORT}`,
  NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${GATEWAY_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  RAZORPAY_KEY_ID: "rzp_test_kce2e",
  RAZORPAY_KEY_SECRET: RAZORPAY_TEST_SECRET,
  RAZORPAY_WEBHOOK_SECRET,
  RAZORPAY_API_BASE: `http://localhost:${GATEWAY_PORT}/razorpay`,
  RATE_LIMIT_SALT: "e2e",
};
