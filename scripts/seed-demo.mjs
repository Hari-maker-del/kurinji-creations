// Fills a LOCAL database with obviously fictional demo data so the app can be developed and tested.
// Refuses to run against anything that is not on this machine.
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) { console.error("Demo data can only be added to a local database."); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });
const ok = async p => { const { data, error } = await p; if (error) throw new Error(JSON.stringify(error)); return data; };

// Simple studio-style drawings, so screens can be judged with images in place. Real listings need real photographs.
const metal = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const art = {
  studs: c => [-150, 150].map(x => `<g transform="translate(${400 + x} 420)"><circle r="92" fill="url(#m)"/>${[0, 60, 120, 180, 240, 300].map(r => `<ellipse rx="26" ry="50" cy="-46" fill="${c}" transform="rotate(${r})"/>`).join("")}<circle r="24" fill="url(#m)"/></g>`).join(""),
  drops: c => [-140, 140].map(x => `<g transform="translate(${400 + x} 250)"><path d="M0 0c40-46 70 10 18 34" fill="none" stroke="url(#m)" stroke-width="10"/><path d="M0 60c80 90 96 210 0 250c-96-40-80-160 0-250z" fill="url(#m)"/><path d="M0 110c46 60 56 130 0 160c-56-30-46-100 0-160z" fill="${c}"/>${[-60, -30, 0, 30, 60].map(d => `<circle cx="${d}" cy="${330 - Math.abs(d) / 3}" r="12" fill="url(#m)"/>`).join("")}</g>`).join(""),
  necklace: c => `<path d="M170 170c10 330 180 400 230 400s220-70 230-400" fill="none" stroke="url(#m)" stroke-width="13" stroke-dasharray="20 7"/><path d="M400 560l60 66-60 96-60-96z" fill="${c}" stroke="url(#m)" stroke-width="12"/>`,
  ring: c => `<circle cx="400" cy="480" r="170" fill="none" stroke="url(#m)" stroke-width="38"/><path d="M330 300l36-60h68l36 60-70 84z" fill="${c}" stroke="#fff" stroke-opacity=".6" stroke-width="6"/>`,
  bracelet: c => `<ellipse cx="400" cy="430" rx="230" ry="150" fill="none" stroke="url(#m)" stroke-width="34"/>${Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283; return `<circle cx="${400 + 230 * Math.cos(a)}" cy="${430 + 150 * Math.sin(a)}" r="24" fill="${i % 2 ? c : "url(#m)"}"/>`; }).join("")}`,
  watch: c => `<rect x="335" y="90" width="130" height="640" rx="34" fill="${c}"/><circle cx="400" cy="410" r="168" fill="url(#m)"/><circle cx="400" cy="410" r="138" fill="#fbfbfd"/>${Array.from({ length: 12 }, (_, i) => `<rect x="396" y="286" width="8" height="26" fill="#243" transform="rotate(${i * 30} 400 410)"/>`).join("")}<path d="M400 410V318M400 410l62 38" stroke="#1b2340" stroke-width="12" stroke-linecap="round"/>`,
  sunglasses: c => `<path d="M120 360q140-46 240 0q40-30 80 0q100-46 240 0" fill="none" stroke="url(#m)" stroke-width="20"/><path d="M130 366h220q12 170-105 172T130 366zM450 366h220q2 170-115 172T450 366z" fill="${c}" stroke="url(#m)" stroke-width="16"/><path d="M170 400l60-14M490 400l60-14" stroke="#fff" stroke-opacity=".5" stroke-width="14"/>`,
  wallet: c => `<rect x="170" y="260" width="460" height="320" rx="30" fill="${c}"/><path d="M170 330h460" stroke="#fff" stroke-opacity=".25" stroke-width="5" stroke-dasharray="14 9"/><rect x="500" y="380" width="160" height="90" rx="22" fill="${c}" stroke="#fff" stroke-opacity=".3" stroke-width="5"/><circle cx="545" cy="425" r="17" fill="url(#m)"/>`,
  belt: c => `<path d="M400 400m-190 0a190 190 0 1 0 380 0a190 190 0 1 0-380 0" fill="none" stroke="${c}" stroke-width="66"/><rect x="330" y="534" width="140" height="112" rx="16" fill="none" stroke="url(#m)" stroke-width="22"/><path d="M400 540v100" stroke="url(#m)" stroke-width="14"/>`,
  bag: c => `<path d="M280 330c0-190 240-190 240 0" fill="none" stroke="${c}" stroke-width="24"/><path d="M190 330h420l44 310q4 30-28 30H174q-32 0-28-30z" fill="${c}"/><rect x="352" y="318" width="96" height="70" rx="12" fill="url(#m)"/><path d="M178 470h444" stroke="#fff" stroke-opacity=".22" stroke-width="5" stroke-dasharray="14 9"/>`,
  scarf: c => `<path d="M230 200q170 120 340 0l40 90q-210 150-420 0z" fill="${c}"/><path d="M300 330l-40 380h130l40-360zM430 340l30 330h110l-60-370z" fill="${c}"/><path d="M270 640h128M455 610h105" stroke="#fff" stroke-opacity=".4" stroke-width="10"/>`,
  scrunchie: c => `<path d="${Array.from({ length: 19 }, (_, i) => { const a = i / 18 * 6.283, r = 215; return `${i ? "Q" + (400 + 285 * Math.cos(a - .175)) + " " + (420 + 285 * Math.sin(a - .175)) + " " : "M"}${400 + r * Math.cos(a)} ${420 + r * Math.sin(a)}`; }).join("")}Z" fill="${c}"/><circle cx="400" cy="420" r="112" fill="#e9ecf4"/>`,
  phone: c => `<rect x="260" y="110" width="280" height="580" rx="52" fill="${c}"/><rect x="292" y="142" width="124" height="130" rx="32" fill="#fff" fill-opacity=".25"/><circle cx="330" cy="182" r="22" fill="#111a33"/><circle cx="380" cy="230" r="22" fill="#111a33"/><g transform="translate(400 470)">${[0, 72, 144, 216, 288].map(r => `<ellipse rx="22" ry="50" cy="-46" fill="#fff" fill-opacity=".55" transform="rotate(${r})"/>`).join("")}</g>`,
  passport: c => `<rect x="230" y="150" width="340" height="490" rx="26" fill="${c}"/><circle cx="400" cy="340" r="74" fill="none" stroke="url(#m)" stroke-width="10"/><path d="M326 340h148M400 266q-50 74 0 148q50-74 0-148" fill="none" stroke="url(#m)" stroke-width="8"/><rect x="300" y="490" width="200" height="18" rx="9" fill="url(#m)"/>`,
  gift: c => `<rect x="190" y="330" width="420" height="320" rx="14" fill="${c}"/><rect x="170" y="270" width="460" height="84" rx="14" fill="${c}" stroke="#fff" stroke-opacity=".25" stroke-width="4"/><path d="M400 270v380" stroke="url(#m)" stroke-width="44"/><path d="M400 268c-150-10-150-150-60-130c50 12 60 90 60 130c0-40 10-118 60-130c90-20 90 120-60 130z" fill="url(#m)"/>`
};
const bg = ["#e7ebf5", "#e4ebe6", "#ece8f3", "#f0ebe6"];
const picture = (kind, colour, gold, i, turn = 0) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="1000" height="1250"><defs>${gold ? metal("m", "#fbe7b0", "#cf9f47", "#8d6320") : metal("m", "#ffffff", "#b9c0cf", "#76809a")}<radialGradient id="b" cx=".5" cy=".35" r=".9"><stop stop-color="#fff"/><stop offset="1" stop-color="${bg[i % 4]}"/></radialGradient><filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#1b2340" flood-opacity=".28"/></filter></defs><rect width="800" height="1000" fill="url(#b)"/><g filter="url(#s)" transform="translate(0 80) rotate(${turn} 400 420) ${turn ? "translate(-80 -80) scale(1.2)" : ""}">${art[kind](colour)}</g></svg>`)).webp({ quality: 82 }).toBuffer();

const user = async (email, name, phone) => { const { data, error } = await db.auth.admin.createUser({ email, password: "demo-password-1", email_confirm: true, phone, phone_confirm: !!phone, user_metadata: { full_name: name } }); if (error) throw error; return data.user.id; };
const owner = await user("owner@demo.test", "Demo Owner"), sellerUser = await user("seller@demo.test", "Demo Seller"), shopper = await user("shopper@demo.test", "Demo Shopper", "919000000002");
await ok(db.from("store_admins").insert({ user_id: owner }));
const seller = await ok(db.from("sellers").insert({ owner_user_id: sellerUser, business_name: "Demo Leather Works", slug: "demo-leather-works", status: "approved", commission_bps: 1200, approved_at: new Date().toISOString() }).select().single());
await ok(db.from("seller_private").insert({ seller_id: seller.id, contact_name: "Demo Seller", phone: "9000000003", email: "seller@demo.test", pan: "ABCDE1234F", bank_holder: "Demo Seller", bank_account: "000000000000", bank_ifsc: "DEMO0000000", address: "1 Demo Street, Coimbatore", pincode: "641001", agreement_accepted_at: new Date().toISOString() }));
await ok(db.from("warehouses").insert({ seller_id: seller.id, name: "Demo pickup", address: "1 Demo Street, Coimbatore", pincode: "641001" }));
await ok(db.from("store_settings").upsert([{ key: "shipping", value: { standard_paise: 4900, free_above_paise: 99900, express_paise: 12900, gift_wrap_paise: 3900 } }, { key: "cod", value: { enabled: true, fee_paise: 2900, max_order_paise: 500000 } }]));
await ok(db.from("serviceable_pincodes").insert([{ prefix: "6", min_days: 2, max_days: 4, cod: true, express: true, is_active: true }, { prefix: "5", min_days: 3, max_days: 6, cod: true, express: false, is_active: true }, { prefix: "19", min_days: 5, max_days: 9, cod: false, express: false, is_active: false }]));
await ok(db.from("promo_codes").insert([{ code: "DEMO10", discount_type: "percent", discount_value: 10, min_order_paise: 50000, max_discount_paise: 30000, description: "10% off orders above ₹500" }, { code: "FIRST100", discount_type: "fixed", discount_value: 10000, min_order_paise: 60000, first_order_only: true, description: "₹100 off your first order" }], { defaultToNull: false }));
const brands = Object.fromEntries((await ok(db.from("brands").insert(["Kurinji Studio", "Demo Leather", "Demo Optics"].map(name => ({ name, slug: name.toLowerCase().replace(/ /g, "-") }))).select())).map(b => [b.name, b.id]));
const cats = Object.fromEntries((await ok(db.from("product_categories").select("id,slug"))).map(c => [c.slug, c.id]));
const S = seller.id, K = "Kurinji Studio", L = "Demo Leather", O = "Demo Optics";
// name, category, art, colour name, colour, gold metal, price, mrp, stock, material, brand, audience, seller, extra
const rows = [
  ["Blue bloom stud earrings", "earrings", "studs", "Blue", "#3c53b8", 0, 449, 599, 14, "Silver-plated brass", K, "women", null, { is_featured: true }],
  ["Temple drop jhumkas", "earrings", "drops", "Maroon", "#8c2240", 1, 899, 1299, 8, "Gold-plated brass", K, "women", null, { is_featured: true, links: ["traditional-jewellery"] }],
  ["Violet teardrop earrings", "earrings", "drops", "Violet", "#7a67c9", 0, 649, null, 2, "Silver-plated brass", K, "women", null],
  ["Diamond-cut pendant necklace", "necklaces", "necklace", "Blue", "#2f49a8", 0, 1199, 1599, 6, "Sterling silver", K, "women", null, { is_featured: true }],
  ["Emerald layered chain", "necklaces", "necklace", "Green", "#1f7a5a", 1, 1499, 1999, 5, "Gold-plated brass", K, "women", null],
  ["Solitaire ring", "rings", "ring", "Clear", "#bcd4f5", 0, 799, 999, 0, "Sterling silver", K, "everyone", null, { variants: [["", "12", 4], ["", "14", 3], ["", "16", 0]] }],
  ["Beaded bracelet", "bracelets", "bracelet", "Violet", "#6d5bc0", 0, 349, 499, 20, "Glass beads", K, "everyone", null, { sale_price_paise: 27900, sale_ends_at: new Date(Date.now() + 864e5 * 3).toISOString() }],
  ["Name-ready charm bracelet", "custom-jewellery", "bracelet", "Rose", "#d17a93", 1, 599, null, 9, "Gold-plated brass", K, "women", null, { allows_customization: true, customization_notes: "Tell us the name or initials you would like.", links: ["personalised-accessories"] }],
  ["Minimal dial watch", "watches", "watch", "Navy", "#22305f", 0, 2499, 3499, 7, "Vegan leather strap", O, "everyone", S, { warranty: "6 months, covers the movement", is_featured: true }],
  ["Tan strap field watch", "watches", "watch", "Tan", "#a86a3d", 1, 2899, 3299, 4, "Leather strap", O, "men", S],
  ["Round sunglasses", "sunglasses", "sunglasses", "Black", "#1c2233", 0, 999, 1499, 15, "Metal frame", O, "everyone", S, { warranty: "3 months" }],
  ["Green tint aviators", "sunglasses", "sunglasses", "Green", "#3f6b57", 1, 1299, 1799, 11, "Metal frame", O, "men", S],
  ["Bifold leather wallet", "wallets", "wallet", "Brown", "#7a4528", 1, 899, 1299, 0, "Leather", L, "men", S, { variants: [["Brown", "", 12], ["Black", "", 5]] }],
  ["Slim card wallet", "wallets", "wallet", "Navy", "#26376f", 0, 549, 699, 18, "Leather", L, "everyone", S],
  ["Classic formal belt", "belts", "belt", "Black", "#1d2130", 0, 799, 1099, 0, "Leather", L, "men", S, { variants: [["Black", "32", 6], ["Black", "34", 8], ["Black", "36", 2]] }],
  ["Structured day handbag", "handbags", "bag", "Rose", "#b8627a", 1, 1899, 2499, 6, "Vegan leather", L, "women", S, { is_featured: true }],
  ["Everyday tote", "handbags", "bag", "Navy", "#2b3b78", 0, 1299, 1499, 9, "Canvas", L, "women", S],
  ["Printed cotton scarf", "scarves", "scarf", "Teal", "#2e7f86", 0, 499, 799, 25, "Cotton", K, "women", null],
  ["Satin scrunchie", "scrunchies", "scrunchie", "Violet", "#8b79d6", 0, 149, 199, 40, "Satin", K, "women", null],
  ["Floral phone case", "phone-cases", "phone", "Violet", "#6c5fb5", 0, 399, 599, 0, "Polycarbonate", K, "everyone", null, { variants: [["Violet", "iPhone 15", 10], ["Violet", "Galaxy S24", 7]] }],
  ["Leather passport holder", "passport-holders", "passport", "Brown", "#7b4a2f", 1, 699, 899, 13, "Leather", L, "everyone", S],
  ["Festive gift set", "gift-sets", "gift", "Maroon", "#8d2947", 1, 1599, 1999, 5, "Assorted", K, "everyone", null, { links: ["birthday-gifts"] }]
];
let n = 0;
for (const [name, cat, kind, colour, hex, gold, price, mrp, stock, material, brand, audience, sid, x = {}] of rows) {
  const { variants, links, ...extra } = x, slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const p = await ok(db.from("products").insert({ name, slug, category_id: cats[cat], ...(sid ? { seller_id: sid } : {}), brand_id: brands[brand], price_paise: price * 100, compare_at_price_paise: mrp ? mrp * 100 : null, stock_quantity: stock, material, colour, audience, is_active: true,
    short_description: `${material} in ${colour.toLowerCase()}.`, description: `Demo listing used for development. ${name}, made in ${material.toLowerCase()}.`, dimensions: "Demo dimensions", care_instructions: "Keep dry and store in its pouch.", specs: { "Country of origin": "India" }, created_at: new Date(Date.now() - n * 36e5).toISOString(), ...extra }).select().single());
  if (variants) await ok(db.from("product_variants").insert(variants.map(([c, s, q], i) => ({ product_id: p.id, colour: c || null, size: s || null, stock_quantity: q, sort_order: i }))));
  if (links) await ok(db.from("product_category_links").insert(links.map(l => ({ product_id: p.id, category_id: cats[l] }))));
  await Promise.all([0, -14].map(async (turn, i) => {
    const path = `${p.id}/${i}.webp`, up = await db.storage.from("product-images").upload(path, await picture(kind, hex, gold, n, turn), { contentType: "image/webp" });
    if (up.error) throw up.error;
    await ok(db.from("product_images").insert({ product_id: p.id, image_url: db.storage.from("product-images").getPublicUrl(path).data.publicUrl, alt_text: i ? `${name}, close view` : name, sort_order: i, is_primary: !i }));
  }));
  n++;
}
await ok(db.from("addresses").insert({ user_id: shopper, name: "Demo Shopper", phone: "9000000002", line1: "12 Demo Nagar", city: "Coimbatore", state: "Tamil Nadu", pincode: "641001", is_default: true }));
console.log(`Added ${n} demo products. Sign in as owner@demo.test, seller@demo.test or shopper@demo.test with "demo-password-1".`);
