// LOCAL DEVELOPMENT ONLY. One origin that behaves like a hosted Supabase project:
// /auth/v1 -> Supabase Auth, /rest/v1 -> PostgREST, /storage/v1 -> files on disk with RLS checked in Postgres.
// It also hosts a stand-in for Razorpay's API under /razorpay so payment code can be exercised offline.
import http from "node:http";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const { PORT = "54321", AUTH_PORT = "9999", REST_PORT = "3001", FILES = "/opt/kc-stack/files", RAZORPAY_KEY_SECRET = "local_secret" } = process.env;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
const body = req => new Promise(resolve => { const c = []; req.on("data", d => c.push(d)); req.on("end", () => resolve(Buffer.concat(c))); });
const json = (res, status, data) => { res.writeHead(status, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(data)); };
const orders = new Map(), payments = new Map(), signed = new Map();

function proxy(req, res, port, target) {
  const headers = { ...req.headers, host: `127.0.0.1:${port}` };
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const upstream = http.request({ host: "127.0.0.1", port, path: target, method: req.method, headers }, r => {
    res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res);
  });
  upstream.on("error", () => json(res, 502, { message: "upstream unavailable" }));
  req.pipe(upstream);
}
async function objectRow(req, method, bucket, name) {
  const query = method === "POST" ? "" : `?bucket_id=eq.${bucket}&name=eq.${encodeURIComponent(name)}`;
  return fetch(`http://127.0.0.1:${REST_PORT}/objects${query}`, {
    method, headers: { authorization: req.headers.authorization, "content-type": "application/json", "content-profile": "storage", "accept-profile": "storage" },
    body: method === "POST" ? JSON.stringify({ bucket_id: bucket, name }) : undefined
  });
}
const mime = f => ({ ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf", ".svg": "image/svg+xml" })[path.extname(f)] ?? "image/jpeg";
const file = (bucket, name) => { const p = path.resolve(FILES, bucket, name); if (!p.startsWith(path.resolve(FILES))) throw new Error("bad path"); return p; };

async function storage(req, res, url) {
  const p = decodeURIComponent(url.pathname.replace("/storage/v1/object/", ""));
  const [head, ...rest] = p.split("/");
  if (req.method === "GET") {
    const [bucket, ...n] = head === "public" || head === "sign" ? rest : [head, ...rest];
    if (head === "sign" && signed.get(url.searchParams.get("token")) !== [bucket, ...n].join("/")) return json(res, 400, { message: "invalid signature" });
    if (head !== "public" && head !== "sign") return json(res, 400, { message: "unsupported" });
    try { const f = file(bucket, n.join("/")); const data = await readFile(f); res.writeHead(200, { ...cors, "content-type": mime(f), "cache-control": "max-age=3600" }); return res.end(data); }
    catch { return json(res, 404, { message: "not found" }); }
  }
  if (head === "sign") { await body(req); const token = randomUUID(); signed.set(token, rest.join("/")); return json(res, 200, { signedURL: `/object/sign/${rest.join("/")}?token=${token}` }); }
  if (req.method === "DELETE") { const { prefixes = [] } = JSON.parse(await body(req)); for (const n of prefixes) { await objectRow(req, "DELETE", head, n); await rm(file(head, n), { force: true }); } return json(res, 200, []); }
  let data = await body(req);
  const boundary = /boundary=(.+)$/.exec(req.headers["content-type"] ?? "")?.[1];
  if (boundary) {
    const form = await new Response(data, { headers: { "content-type": req.headers["content-type"] } }).formData();
    for (const [, v] of form) if (typeof v !== "string") data = Buffer.from(await v.arrayBuffer());
  }
  const row = await objectRow(req, "POST", head, rest.join("/"));
  if (!row.ok) return json(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
  const f = file(head, rest.join("/")); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, data);
  json(res, 200, { Id: randomUUID(), Key: p });
}
async function razorpay(req, res, url) {
  const p = url.pathname.replace("/razorpay/v1", ""); const raw = await body(req); const b = raw.length ? JSON.parse(raw) : {};
  const id = prefix => prefix + randomBytes(7).toString("hex");
  if (p === "/orders") { const o = { id: id("order_"), ...b, status: "created" }; orders.set(o.id, o); return json(res, 200, o); }
  // Not part of Razorpay: lets a test play the part of the shopper paying in the Razorpay window.
  if (p === "/simulate-payment") {
    const o = orders.get(b.order_id); if (!o) return json(res, 404, {});
    const pay = { id: id("pay_"), order_id: o.id, amount: b.amount ?? o.amount, currency: "INR", status: b.status ?? "captured" }; payments.set(pay.id, pay);
    return json(res, 200, { razorpay_order_id: o.id, razorpay_payment_id: pay.id, razorpay_signature: createHmac("sha256", RAZORPAY_KEY_SECRET).update(`${o.id}|${pay.id}`).digest("hex") });
  }
  const m = /^\/payments\/([^/]+)(\/refund)?$/.exec(p); const pay = m && payments.get(m[1]);
  if (!pay) return json(res, 404, { error: { description: "not found" } });
  if (m[2]) { if ((pay.refunded ?? 0) + b.amount > pay.amount) return json(res, 400, { error: { description: "The refund amount is greater than the captured amount" } }); pay.refunded = (pay.refunded ?? 0) + b.amount; return json(res, 200, { id: id("rfnd_"), payment_id: pay.id, amount: b.amount, status: "processed" }); }
  json(res, 200, pay);
}
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (url.pathname.startsWith("/auth/v1")) return proxy(req, res, AUTH_PORT, req.url.replace("/auth/v1", "") || "/");
  if (url.pathname.startsWith("/rest/v1")) return proxy(req, res, REST_PORT, req.url.replace("/rest/v1", "") || "/");
  const run = url.pathname.startsWith("/storage/v1") ? storage : url.pathname.startsWith("/razorpay") ? razorpay : null;
  if (!run) return json(res, 404, { message: "not found" });
  run(req, res, url).catch(e => json(res, 500, { message: String(e) }));
}).listen(Number(PORT), () => console.log("gateway on", PORT));
