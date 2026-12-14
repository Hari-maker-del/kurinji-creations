// Local stand-in for the Supabase API gateway (REST only) plus a mock Razorpay API.
// Used exclusively by the Playwright suite.
import http from "node:http";
import { GATEWAY_PORT, POSTGREST_PORT, RAZORPAY_TEST_SECRET } from "./env.mjs";

const orders = new Map();
const payments = new Map();
let counter = 0;

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString()));
  });
}

async function razorpay(req, res, path) {
  const auth = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
  if (!auth.endsWith(`:${RAZORPAY_TEST_SECRET}`)) return send(res, 401, { error: { description: "Authentication failed" } });
  if (req.method === "POST" && path === "/v1/orders") {
    const body = JSON.parse(await readBody(req));
    const id = `order_E2E${String(++counter).padStart(8, "0")}`;
    const order = { id, amount: body.amount, currency: body.currency, receipt: body.receipt, status: "created" };
    orders.set(id, order);
    return send(res, 200, order);
  }
  // Test helper: simulate the customer completing payment in the Razorpay window.
  if (req.method === "POST" && path === "/__test/pay") {
    const { orderId } = JSON.parse(await readBody(req));
    const order = orders.get(orderId);
    if (!order) return send(res, 404, { error: "unknown order" });
    const id = `pay_E2E${String(++counter).padStart(8, "0")}`;
    payments.set(id, { id, order_id: orderId, amount: order.amount, currency: order.currency, status: "captured", method: "upi" });
    return send(res, 200, { paymentId: id });
  }
  const payment = path.match(/^\/v1\/payments\/([\w]+)$/);
  if (req.method === "GET" && payment) {
    const found = payments.get(payment[1]);
    return found ? send(res, 200, found) : send(res, 404, { error: { description: "not found" } });
  }
  return send(res, 404, { error: { description: "unsupported in mock" } });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "OPTIONS") return send(res, 204, {});
    if (url.pathname.startsWith("/razorpay/")) return razorpay(req, res, url.pathname.slice("/razorpay".length));
    if (url.pathname.startsWith("/auth/v1/")) return send(res, 401, { code: 401, msg: "no session in e2e stack" });
    if (!url.pathname.startsWith("/rest/v1/")) return send(res, 404, { message: "not available in e2e stack" });
    const upstream = http.request(
      { host: "127.0.0.1", port: POSTGREST_PORT, method: req.method, path: url.pathname.slice("/rest/v1".length) + url.search, headers: { ...req.headers, host: `127.0.0.1:${POSTGREST_PORT}` } },
      (up) => {
        res.writeHead(up.statusCode ?? 502, { ...up.headers, "access-control-allow-origin": "*" });
        up.pipe(res);
      },
    );
    upstream.on("error", () => send(res, 502, { message: "PostgREST unavailable" }));
    req.pipe(upstream);
  })
  .listen(GATEWAY_PORT, () => console.log(`e2e gateway on ${GATEWAY_PORT}`));
