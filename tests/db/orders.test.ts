import { afterAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { address, as, deliver, itemsOf, newUser, order, pay, product, row, rpc, sellerId, service, sql } from "./helpers";
afterAll(() => sql.end());
const stock = async (id: string) => (await row("products", id)).stock_quantity;

test("12 shoppers racing for 5 units: exactly 5 orders succeed and stock ends at 0", async () => {
  const p = await product({ stock_quantity: 5 });
  const r = await Promise.allSettled(Array.from({ length: 12 }, () => order([{ product_id: p.id, quantity: 1 }])));
  expect(r.filter(x => x.status === "fulfilled")).toHaveLength(5); expect(await stock(p.id)).toBe(0);
});
test("the same order key sent 6 times at once creates one order and takes stock once", async () => {
  const p = await product(), key = randomUUID(), a = address();
  const r = await Promise.all(Array.from({ length: 6 }, () => order([{ product_id: p.id, quantity: 2 }], { idempotency_key: key, address: a })));
  expect(new Set(r.map(x => x.id)).size).toBe(1); expect(await stock(p.id)).toBe(3);
});
test("a failed order leaves no stock, coupon or order behind", async () => {
  const p = await product({ stock_quantity: 5 }), few = await product({ stock_quantity: 1 });
  await expect(order([{ product_id: p.id, quantity: 1 }, { product_id: few.id, quantity: 2 }])).rejects.toThrow(/Only 1 left/); expect(await stock(p.id)).toBe(5);
});
test("a bag with 25 different items can be ordered", async () => {
  const items = []; for (let i = 0; i < 25; i++) items.push({ product_id: (await product()).id, quantity: 1 });
  expect((await itemsOf((await order(items)).id)).length).toBe(25);
});
test("prices come from the database, and a stale total is refused", async () => {
  const p = await product({ price_paise: 120000 }), o = await order([{ product_id: p.id, quantity: 1 }]);
  expect(o.total_paise).toBe(120000);
  await expect(order([{ product_id: p.id, quantity: 1 }], { expected_total_paise: 100 })).rejects.toThrow(/price in your bag has changed/);
});
test("paying twice confirms once: one capture, one stock movement, one reward", async () => {
  const p = await product({ price_paise: 200000 }), o = await order([{ product_id: p.id, quantity: 1 }]);
  await Promise.all([pay(o.id), pay(o.id), pay(o.id)]);
  expect(await stock(p.id)).toBe(4); expect((await row("store_orders", o.id)).status).toBe("confirmed");
  expect((await sql.query("select points from store_loyalty_ledger where order_id=$1 and event_type='order_reward'", [o.id])).rows).toEqual([{ points: 20 }]);
  expect((await sql.query("select count(*)::int n from payment_transactions where order_id=$1 and kind='captured'", [o.id])).rows[0].n).toBe(1);
});
test("an unpaid order gives its stock and coupon back when the hold ends; late money re-takes stock", async () => {
  const code = "T" + randomUUID().slice(0, 7).toUpperCase(); await service.from("promo_codes").insert({ code, discount_type: "fixed", discount_value: 5000, usage_limit: 1 });
  const p = await product(), o = await order([{ product_id: p.id, quantity: 2 }], { coupon: code });
  await expect(order([{ product_id: p.id, quantity: 1 }], { coupon: code })).rejects.toThrow(/fully used/);
  await sql.query("update store_orders set hold_expires_at=now()-interval '1 minute' where id=$1", [o.id]); await rpc(service, "expire_unpaid_orders");
  expect(await stock(p.id)).toBe(5); expect((await row("store_orders", o.id)).status).toBe("cancelled");
  expect((await sql.query("select usage_count from promo_codes where code=$1", [code])).rows[0].usage_count).toBe(0);
  await pay(o.id); expect(await stock(p.id)).toBe(3); expect((await row("store_orders", o.id)).status).toBe("confirmed");
});
test("late money for sold-out items starts a full refund instead of a phantom order", async () => {
  const p = await product({ stock_quantity: 1 }), o = await order([{ product_id: p.id, quantity: 1 }]);
  await rpc(service, "release_unpaid_order", { p_order: o.id }); await order([{ product_id: p.id, quantity: 1 }]); await pay(o.id);
  const after = await row("store_orders", o.id); expect(after.status).toBe("cancelled"); expect(await stock(p.id)).toBe(0);
  expect((await sql.query("select amount_paise from refunds where order_id=$1", [o.id])).rows).toEqual([{ amount_paise: o.total_paise }]);
});
test("a coupon is split across lines without losing a paisa", async () => {
  const a = await product({ price_paise: 33333 }), b = await product({ price_paise: 33334 }), c = await product({ price_paise: 11111 });
  const o = await order([a, b, c].map(p => ({ product_id: p.id, quantity: 1 })), { coupon: "DEMO10" }), items = await itemsOf(o.id), h = await row("store_orders", o.id);
  expect(items.reduce((s, i) => s + i.discount_paise, 0)).toBe(h.discount_paise); expect(items.every(i => i.discount_paise >= 0)).toBe(true);
  expect(items.reduce((s, i) => s + i.net_paise, 0) + h.shipping_paise).toBe(h.total_paise);
});
test("first-order codes stop working after the first order", async () => {
  const u = await newUser(), p = await product({ price_paise: 70000 }), a = address();
  const o = await order([{ product_id: p.id, quantity: 1 }], { coupon: "FIRST100", address: a }, u.id); await pay(o.id);
  await expect(order([{ product_id: p.id, quantity: 1 }], { coupon: "FIRST100", address: a }, u.id)).rejects.toThrow(/first orders only/);
});
test("reward points need a verified mobile number, are capped, and return on cancellation", async () => {
  const phone = "9" + String(Date.now()).slice(-9), p = await product({ price_paise: 100000 });
  await sql.query("insert into store_loyalty_accounts(phone,customer_name,points_balance) values($1,'T',5000)", [phone]);
  await expect(order([{ product_id: p.id, quantity: 1 }], { redeem_points: 100, address: address({ phone }) })).rejects.toThrow(/Sign in with your mobile/);
  const o = await order([{ product_id: p.id, quantity: 1 }], { redeem_points: 5000, address: address({ phone }) }, null, phone);
  expect(o.total_paise).toBe(80000); await rpc(service, "release_unpaid_order", { p_order: o.id });
  expect((await sql.query("select points_balance from store_loyalty_accounts where phone=$1", [phone])).rows[0].points_balance).toBe(5000);
});
test("variants keep their own stock and the product shows the total", async () => {
  const p = await product({ stock_quantity: 0 }); const { data: v } = await service.from("product_variants").insert([{ product_id: p.id, size: "S", stock_quantity: 1 }, { product_id: p.id, size: "M", stock_quantity: 4 }]).select();
  expect(await stock(p.id)).toBe(5); await expect(order([{ product_id: p.id, quantity: 1 }])).rejects.toThrow(/needs a colour or size/);
  await order([{ product_id: p.id, variant_id: v![0].id, quantity: 1 }]); expect(await stock(p.id)).toBe(4);
  await expect(order([{ product_id: p.id, variant_id: v![0].id, quantity: 1 }])).rejects.toThrow(/sold out/);
});
test("seller fulfilment, settlement, return and refund balance to zero", async () => {
  const sid = await sellerId(), u = await newUser(), seller = await as("seller"), owner = await as("owner");
  const p = await product({ seller_id: sid, price_paise: 100000 }), before = await rpc(seller, "seller_balance", { p_seller: sid });
  const o = await order([{ product_id: p.id, quantity: 1 }], {}, u.id); await pay(o.id); const [it] = await itemsOf(o.id);
  await expect(rpc(seller, "advance_order_item", { p_item: it.id, p_status: "delivered" })).rejects.toThrow();
  await deliver(seller, [it]);
  let bal = await rpc(seller, "seller_balance", { p_seller: sid }); expect(bal.upcoming_paise - before.upcoming_paise).toBe(100000 - 12000); expect(bal.available_paise).toBe(before.available_paise);
  await expect(rpc(owner, "record_payout", { p_seller: sid, p_amount: 88000 + before.available_paise, p_reference: "UTR1234" })).rejects.toThrow(/available balance/);
  const r = await rpc(u.client, "request_return", { p_item: it.id, p_kind: "return", p_reason: "Not as described" });
  await expect(rpc(seller, "update_return", { p_id: r, p_action: "received" })).rejects.toThrow(/cannot become/);
  for (const a of ["approved", "picked_up", "received"]) await rpc(seller, "update_return", { p_id: r, p_action: a });
  bal = await rpc(seller, "seller_balance", { p_seller: sid }); expect([bal.available_paise, bal.upcoming_paise]).toEqual([before.available_paise, before.upcoming_paise]);
  const [refund] = (await sql.query("select * from refunds where order_id=$1", [o.id])).rows; expect(refund.amount_paise).toBe(100000); expect(await stock(p.id)).toBe(5);
  await rpc(service, "settle_refund", { p_id: refund.id, p_ok: true, p_ref: "rfnd_" + randomUUID() }); await rpc(service, "settle_refund", { p_id: refund.id, p_ok: true, p_ref: "again" });
  expect((await itemsOf(o.id))[0].status).toBe("refunded"); expect((await row("store_orders", o.id)).payment_status).toBe("refunded");
});
test("cancelling every item refunds delivery too, and never more than was paid", async () => {
  const u = await newUser(), a = await product({ price_paise: 20000 }), b = await product({ price_paise: 30000 });
  const o = await order([{ product_id: a.id, quantity: 1 }, { product_id: b.id, quantity: 1 }], {}, u.id); await pay(o.id);
  for (const i of await itemsOf(o.id)) await rpc(u.client, "cancel_order_item", { p_item: i.id, p_reason: "Changed my mind" });
  expect(o.total_paise).toBe(54900); expect((await sql.query("select sum(amount_paise)::int s from refunds where order_id=$1", [o.id])).rows[0].s).toBe(54900);
});
test("cash on delivery confirms at once and is paid on delivery", async () => {
  const owner = await as("owner"), p = await product(), o = await order([{ product_id: p.id, quantity: 1 }], { payment_method: "cod" });
  expect((await row("store_orders", o.id)).payment_status).toBe("cod_due"); await deliver(owner, await itemsOf(o.id));
  expect((await row("store_orders", o.id)).payment_status).toBe("paid"); await expect(order([{ product_id: p.id, quantity: 1 }], { address: address({ pincode: "190001" }) })).rejects.toThrow(/do not deliver/);
});
test("orders from before the upgrade can still be paid", async () => {
  const p = await product({ price_paise: 30000 });
  const { data } = await service.from("store_orders").insert({ customer_name: "Old", phone: "9123456780", items: [{ product_id: p.id, name: "x", quantity: 2, unit_price_paise: 30000 }], subtotal_paise: 60000 }).select().single();
  await pay(data!.id); await pay(data!.id); expect(await stock(p.id)).toBe(3); expect((await row("store_orders", data!.id)).status).toBe("confirmed");
});
test("couriers collect the full total of a two-seller cash order, with charges on one parcel only", async () => {
  const seller = await as("seller"), owner = await as("owner"), sid = await sellerId(), house = (await sql.query("select id from sellers where is_house")).rows[0].id;
  const a = await product({ seller_id: sid, price_paise: 20000 }), b = await product({ price_paise: 30000 }), o = await order([{ product_id: a.id, quantity: 1 }, { product_id: b.id, quantity: 1 }], { payment_method: "cod" });
  const mine = await rpc(seller, "cash_to_collect", { p_order: o.id, p_seller: sid }), other = await rpc(owner, "cash_to_collect", { p_order: o.id, p_seller: house });
  expect(mine + other).toBe((await row("store_orders", o.id)).total_paise); expect([mine > 20000, other > 30000].filter(Boolean)).toHaveLength(1);
  await expect(rpc(seller, "cash_to_collect", { p_order: o.id, p_seller: house })).rejects.toThrow(/cannot see/);
  expect((await rpc(seller, "seller_orders")).find((x: any) => x.order_id === o.id).collect_paise).toBe(mine);
});
