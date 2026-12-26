/** Reads CSV as spreadsheets write it: quoted cells, doubled quotes, line breaks inside quotes, Windows line ends. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
/** Cells that start like a formula get a leading quote mark, so opening an export cannot run anything. */
export const toCsv = (rows: (string | number | null | undefined)[][]) => rows.map(r => r.map(v => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
export function download(name: string, text: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

export const importColumns = ["name", "category", "price", "mrp", "stock", "sku", "colour", "material", "size", "summary", "description", "hsn", "gst_percent", "return_days"] as const;
export type ImportRow = { line: number; errors: string[]; row: Record<string, unknown> };
/** Checks every line before anything is saved, so the seller can fix the file in one go. */
export function readImport(text: string, categories: { id: string; name: string; slug: string }[]): { error?: string; rows: ImportRow[] } {
  const [head, ...lines] = parseCsv(text); if (!head) return { error: "The file is empty.", rows: [] };
  const names = head.map(h => h.trim().toLowerCase().replace(/\s+/g, "_")); const missing = ["name", "category", "price", "stock"].filter(c => !names.includes(c));
  if (missing.length) return { error: `Missing columns: ${missing.join(", ")}. Start from the sample file.`, rows: [] };
  if (lines.length > 200) return { error: "Upload up to 200 products at a time.", rows: [] };
  const seen = new Set<string>();
  return { rows: lines.map((cells, n) => {
    const get = (c: string) => (cells[names.indexOf(c)] ?? "").trim(); const errors: string[] = [];
    const num = (c: string, label: string, required = false) => { const raw = get(c).replace(/[₹,\s]/g, ""); if (!raw) { if (required) errors.push(`${label} is missing`); return null; } const v = Number(raw); if (!Number.isFinite(v) || v < 0) { errors.push(`${label} is not a number`); return null; } return v; };
    const want = get("category").toLowerCase(); const category = categories.find(c => c.name.toLowerCase() === want || c.slug === want);
    const price = num("price", "Price", true), mrp = num("mrp", "MRP"), stock = num("stock", "Stock", true), gst = num("gst_percent", "GST"), days = num("return_days", "Return days"); const sku = get("sku");
    if (get("name").length < 3) errors.push("Name is missing"); if (!category) errors.push(`Category "${get("category")}" is not known`); if (price === 0) errors.push("Price must be more than 0"); if (price && mrp && mrp < price) errors.push("MRP is lower than the price");
    if (stock !== null && !Number.isInteger(stock)) errors.push("Stock must be a whole number"); if (gst !== null && gst > 40) errors.push("GST is too high"); if (days !== null && (days > 60 || !Number.isInteger(days))) errors.push("Return days must be 0 to 60"); if (sku && seen.has(sku)) errors.push(`SKU ${sku} is used twice`); seen.add(sku);
    return { line: n + 2, errors, row: { name: get("name").slice(0, 140), category_id: category?.id, price_paise: Math.round((price ?? 0) * 100), compare_at_price_paise: mrp ? Math.round(mrp * 100) : null, stock_quantity: stock ?? 0, sku: sku || null, colour: get("colour") || null, material: get("material") || null, size: get("size") || null, short_description: get("summary").slice(0, 200) || null, description: get("description").slice(0, 5000) || null, hsn_code: get("hsn").slice(0, 8) || null, gst_bps: Math.round((gst ?? 0) * 100), return_days: days ?? 7 } };
  }) };
}
