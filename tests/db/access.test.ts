import { afterAll, expect, test } from "vitest";
import { anon, as, deliver, itemsOf, newUser, order, pay, product, row, rpc, sellerId, service, sql } from "./helpers";
afterAll(() => sql.end());
test("only the listed functions can be called without signing in, and every table has row level security", async () => {
  const { rows } = await sql.query("select distinct proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon',oid,'execute') order by 1");
  expect(rows.map(r => r.proname)).toEqual(["can_edit_product", "check_pincode", "effective_price", "has_perm", "house_seller_id", "log_search", "make_slug", "my_permissions", "my_seller_id", "owns_order", "phone10", "product_card", "product_is_live", "public_offers", "recommend", "recommend_for", "search_products", "shared_wishlist", "sponsored", "suggest_search", "track_view", "trending_searches"].sort());
  expect((await sql.query("select tablename from pg_tables where schemaname='public' and not rowsecurity")).rows).toEqual([]);
  const { rows: signedIn } = await sql.query("select proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('authenticated',oid,'execute') and proname in('place_order','move_stock','add_points','notify_user','audit','settle_payment','confirm_paid_order_and_decrement_stock','claim_refund','price_cart')");
  expect(signedIn).toEqual([]);
});
test("visitors and shoppers cannot read private tables", async () => {
  const shopper = (await newUser()).client;
  for (const t of ["store_orders", "seller_private", "seller_documents", "staff_members", "audit_logs", "refunds", "seller_ledger", "addresses", "newsletter_subscribers", "promo_codes", "store_loyalty_accounts", "support_tickets", "payment_transactions", "search_log", "order_notes"])
    for (const c of [anon, shopper]) expect((await c.from(t).select("*")).data ?? [], t).toEqual([]);
});
test("a shopper cannot raise their own role, edit products, or mark orders paid", async () => {
  const u = await newUser(), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], {}, u.id);
  expect((await u.client.from("staff_members").insert({ user_id: u.id, role: "super_admin" })).error).toBeTruthy();
  expect((await u.client.from("store_admins").insert({ user_id: u.id })).error).toBeTruthy();
  await u.client.from("products").update({ price_paise: 1 }).eq("id", p.id); expect((await row("products", p.id)).price_paise).toBe(50000);
  await u.client.from("store_orders").update({ payment_status: "paid" }).eq("id", o.id); expect((await row("store_orders", o.id)).payment_status).toBe("pending");
  expect((await u.client.from("store_orders").insert({ customer_name: "x", phone: "1", items: [], subtotal_paise: 0, payment_status: "paid" })).error).toBeTruthy();
});
test("shoppers cannot see or cancel each other's orders", async () => {
  const a = await newUser(), b = await newUser(), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], {}, a.id); await pay(o.id); const [it] = await itemsOf(o.id);
  expect((await a.client.from("store_order_items").select("*").eq("order_id", o.id)).data).toHaveLength(1); expect((await b.client.from("store_order_items").select("*").eq("order_id", o.id)).data).toEqual([]);
  await expect(rpc(b.client, "cancel_order_item", { p_item: it.id, p_reason: "x" })).rejects.toThrow(/not found/);
});
test("a seller cannot touch another seller's products, orders, balance or documents", async () => {
  const seller = await as("seller"), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }]); await pay(o.id); const [it] = await itemsOf(o.id);
  await seller.from("products").update({ price_paise: 100 }).eq("id", p.id); expect((await row("products", p.id)).price_paise).toBe(50000);
  expect((await seller.from("store_order_items").select("*").eq("id", it.id)).data).toEqual([]);
  await expect(rpc(seller, "advance_order_item", { p_item: it.id, p_status: "packed" })).rejects.toThrow(/cannot update/);
  await expect(rpc(seller, "seller_balance", { p_seller: p.seller_id })).rejects.toThrow(/Not allowed/); await expect(rpc(seller, "sales_report", { p_from: "2020-01-01", p_to: "2030-01-01" })).rejects.toThrow(/permission/);
  expect((await seller.storage.from("product-images").upload(`${p.id}/x.webp`, new Blob(["x"]), { contentType: "image/webp" })).error).toBeTruthy();
});
test("sellers cannot approve or feature their own listing, and edits go back to review", async () => {
  const seller = await as("seller"), owner = await as("owner"), sid = await sellerId();
  const { data: p, error } = await seller.from("products").insert({ name: "Seller piece", slug: "seller-piece-" + Date.now(), price_paise: 10000, stock_quantity: 1, approval_status: "approved", is_featured: true, seller_id: sid }).select().single();
  expect(error).toBeNull(); expect([p.approval_status, p.is_featured]).toEqual(["pending", false]); expect((await anon.from("products").select("id").eq("id", p.id)).data).toEqual([]);
  await seller.from("products").update({ approval_status: "approved" }).eq("id", p.id); expect((await row("products", p.id)).approval_status).toBe("pending");
  await rpc(owner, "approve_product", { p_id: p.id, p_approve: true }); expect((await anon.from("products").select("id").eq("id", p.id)).data).toHaveLength(1);
  await seller.from("products").update({ price_paise: 9000 }).eq("id", p.id); expect((await row("products", p.id)).approval_status).toBe("approved");
  await seller.from("products").update({ name: "Something else" }).eq("id", p.id); expect((await row("products", p.id)).approval_status).toBe("pending");
});
test("staff roles only open what they should", async () => {
  const f = await newUser(), s = await newUser(), owner = await as("owner"); await rpc(owner, "set_staff_role", { p_email: f.email, p_role: "finance" }); await rpc(owner, "set_staff_role", { p_email: s.email, p_role: "support" });
  await expect(rpc(f.client, "approve_product", { p_id: (await product()).id, p_approve: true })).rejects.toThrow(/permission/); expect((await rpc(f.client, "sales_report", { p_from: "2020-01-01", p_to: "2030-01-01" })).orders).toBeGreaterThanOrEqual(0);
  await expect(rpc(s.client, "record_payout", { p_seller: await sellerId(), p_amount: 1, p_reference: "UTR1234" })).rejects.toThrow(/permission/); await expect(rpc(s.client, "set_staff_role", { p_email: s.email, p_role: "super_admin" })).rejects.toThrow(/permission/);
});
test("reviews need a delivered purchase; contact details in a review hold it for checking", async () => {
  const u = await newUser(), owner = await as("owner"), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], {}, u.id); await pay(o.id); const its = await itemsOf(o.id);
  await expect(rpc(u.client, "submit_review", { p_item: its[0].id, p_rating: 5, p_title: "", p_body: "Lovely" })).rejects.toThrow(/after it is delivered/); await deliver(owner, its);
  await expect(rpc((await newUser()).client, "submit_review", { p_item: its[0].id, p_rating: 1, p_title: "", p_body: "" })).rejects.toThrow(/have bought/);
  await rpc(u.client, "submit_review", { p_item: its[0].id, p_rating: 4, p_title: "Nice", p_body: "Lovely" }); expect(Number((await row("products", p.id)).rating_avg)).toBe(4);
  await rpc(u.client, "submit_review", { p_item: its[0].id, p_rating: 4, p_title: "Nice", p_body: "call 9876543210" }); expect((await row("products", p.id)).rating_count).toBe(0);
});
test("search handles spelling, synonyms and filters", async () => {
  const total = async (f: object) => (await rpc(anon, "search_products", { f })).total;
  expect((await rpc(anon, "search_products", { f: { q: "earings" } })).items.slice(0, 3).map((i: any) => i.category)).toEqual(["Earrings", "Earrings", "Earrings"]); expect(await total({ q: "goggles" })).toBeGreaterThanOrEqual(2); expect(await total({ q: "zzqqxx" })).toBe(0); expect(await total({ category: "belts", size: ["34"] })).toBe(1);
  const { items } = await rpc(anon, "search_products", { f: { sort: "price_asc", in_stock: "1", category: "jewellery" } }); expect(items.map((i: any) => i.price_paise)).toEqual(items.map((i: any) => i.price_paise).sort((a: number, b: number) => a - b));
});
test("ad clicks bill once per visitor per day and stop at the budget", async () => {
  const seller = await as("seller"), owner = await as("owner"), sid = await sellerId(), p = await product({ seller_id: sid });
  const id = await rpc(seller, "save_campaign", { p_product: p.id, p_budget: 10000, p_cpc: 5000, p_ends: null }); await expect(rpc(seller, "set_campaign_status", { p_id: id, p_status: "active" })).rejects.toThrow(/cannot change/); await rpc(owner, "set_campaign_status", { p_id: id, p_status: "active" });
  for (const v of ["visitor-aaaaaaaaaaaa", "visitor-aaaaaaaaaaaa", "visitor-bbbbbbbbbbbb", "visitor-cccccccccccc"]) await rpc(service, "record_ad_click", { p_id: id, p_visitor: v });
  const c = await row("ad_campaigns", id); expect([c.clicks, c.spent_paise, c.status]).toEqual([2, 10000, "ended"]);
});
test("a seller's commission, review note and the staff seller list stay private", async () => {
  const shopper = (await newUser()).client, seller = await as("seller"), owner = await as("owner"), id = await sellerId();
  for (const c of [anon, shopper]) { expect((await c.from("sellers").select("commission_bps,review_note")).error).toBeTruthy(); expect((await c.from("sellers").select("business_name").eq("id", id)).data).toHaveLength(1); }
  await expect(rpc(seller, "list_sellers")).rejects.toThrow(/permission/); expect((await rpc(seller, "my_seller")).id).toBe(id); expect(await rpc(shopper, "my_seller")).toBeNull();
  expect((await rpc(owner, "list_sellers", { p_id: id }))[0]).toMatchObject({ commission_bps: 1200, owner_email: "seller@demo.test" }); await expect(rpc(shopper, "search_report")).rejects.toThrow(/permission/);
});
test("marketing staff can change the announcement but no other setting", async () => {
  const u = await newUser(); await sql.query("insert into staff_members(user_id,role) values($1,'product_manager')", [u.id]);
  const set = (key: string, value: object) => u.client.from("store_settings").update({ value }).eq("key", key).select("key"); expect((await set("announcement", { text: "", href: "" })).data).toHaveLength(1); expect((await set("cod", { enabled: false })).data ?? []).toHaveLength(0);
});
test("only staff can use the admin editing functions, each within their role", async () => {
  const shopper = await newUser(), helper = await newUser(), owner = await as("owner"), seller = await as("seller"), sid = await sellerId(), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], {}, shopper.id);
  const calls: [string, object][] = [["customer_detail", { p_id: shopper.id }], ["rename_customer", { p_id: shopper.id, p_name: "Someone" }], ["update_order_details", { p_order: o.id, p: {} }], ["add_order_note", { p_order: o.id, p_body: "x" }], ["admin_update_seller", { p_id: sid, p: { business_name: "Mine now" } }], ["adjust_store_loyalty_points", { p_account_id: sid, p_points: 5, p_reason: "because" }]];
  for (const c of [shopper.client, seller]) { for (const [fn, args] of calls) await expect(rpc(c, fn, args), fn).rejects.toThrow(/permission/); await expect(rpc(c, "admin_feed", {})).rejects.toThrow(/Staff only/); }
  for (const c of [anon, shopper.client]) { expect((await c.from("site_pages").insert({ slug: "hello", title: "Hello" })).error).toBeTruthy(); expect((await c.from("site_faqs").insert({ topic: "Orders", question: "Is this ok?", answer: "no" })).error).toBeTruthy(); await c.from("store_settings").update({ value: { whatsapp: "9000000000" } }).eq("key", "contact"); }
  expect((await sql.query("select value from store_settings where key='contact'")).rows[0].value).toEqual({});
  // The support role sees customers but cannot move a seller's money, edit an owner, or see sellers in the feed.
  await rpc(owner, "set_staff_role", { p_email: helper.email, p_role: "support" }); expect((await rpc(helper.client, "customer_detail", { p_id: shopper.id })).orders).toHaveLength(1);
  await expect(rpc(helper.client, "admin_update_seller", { p_id: sid, p: { bank_account: "999999999" } })).rejects.toThrow(/permission/); await expect(rpc(helper.client, "rename_customer", { p_id: (await sql.query("select user_id from store_admins limit 1")).rows[0].user_id, p_name: "Nope" })).rejects.toThrow(/full access/);
  expect((await rpc(helper.client, "admin_feed", { p_limit: 50 })).map((f: any) => f.kind)).not.toContain("seller");
  // A manager can edit a shop's name but not where its money goes.
  await rpc(owner, "set_staff_role", { p_email: helper.email, p_role: "admin" }); await expect(rpc(helper.client, "admin_update_seller", { p_id: sid, p: { bank_account: "999999999" } })).rejects.toThrow(/full access/);
});
test("staff can correct an order's address until it is sent, and the record keeps both values", async () => {
  const owner = await as("owner"), u = await newUser(), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], {}, u.id); await pay(o.id); const before = await row("store_orders", o.id);
  const to = { name: "Meena R", phone: "9345000009", email: "Meena@Demo.test", line1: "14 Lake View Road", line2: "", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  await expect(rpc(owner, "update_order_details", { p_order: o.id, p: { ...to, pincode: "12" } })).rejects.toThrow(/PIN code/); await rpc(owner, "update_order_details", { p_order: o.id, p: { ...to, total_paise: 1, payment_status: "refunded" } });
  const now = await row("store_orders", o.id); expect([now.customer_name, now.phone, now.email, now.address, now.shipping_address.line1]).toEqual(["Meena R", "9345000009", "meena@demo.test", "14 Lake View Road\nChennai, Tamil Nadu 600001", "14 Lake View Road"]); expect([now.total_paise, now.payment_status]).toEqual([before.total_paise, before.payment_status]);
  const log = (await sql.query("select detail,before from audit_logs where entity='store_orders' and entity_id=$1", [o.id])).rows[0]; expect([log.before.name, log.detail.name]).toEqual([before.customer_name, "Meena R"]);
  await rpc(owner, "add_order_note", { p_order: o.id, p_body: "Called, will be home after six" }); expect((await owner.from("order_notes").select("body").eq("order_id", o.id)).data).toHaveLength(1); expect((await u.client.from("order_notes").select("body")).data).toEqual([]);
  await deliver(owner, await itemsOf(o.id)); await expect(rpc(owner, "update_order_details", { p_order: o.id, p: to })).rejects.toThrow(/can no longer change/);
});
test("bank details never reach the activity record, and the seller hears about the change", async () => {
  const owner = await as("owner"), sid = await sellerId(); const was = (await sql.query("select bank_account from seller_private where seller_id=$1", [sid])).rows[0].bank_account;
  await rpc(owner, "admin_update_seller", { p_id: sid, p: { bank_account: "987654321012" } }); const log = (await sql.query("select detail::text d,before::text b from audit_logs where entity='sellers' and entity_id=$1 order by id desc limit 1", [sid])).rows[0];
  expect(log.d).toContain("changed"); expect(log.d + log.b).not.toContain("987654321012"); expect(log.b).not.toContain(was);
  expect((await sql.query("select title from notifications n join sellers s on s.owner_user_id=n.user_id where s.id=$1 order by n.created_at desc limit 1", [sid])).rows[0].title).toBe("Our team updated your shop details"); await sql.query("update seller_private set bank_account=$2 where seller_id=$1", [sid, was]);
});
test("nobody can register as a seller", async () => {
  const p = { business_name: "New shop" };
  await expect(rpc(anon, "apply_as_seller", { p })).rejects.toThrow(/permission denied/); await expect(rpc((await newUser()).client, "apply_as_seller", { p })).rejects.toThrow(/permission denied/);
  expect((await sql.query("select count(*)::int n from public.site_faqs where answer ilike '%seller%'")).rows[0].n).toBe(0);
});
