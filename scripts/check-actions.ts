/**
 * Runs the real server actions against a real Postgres, with the sign-in and
 * cache layers stubbed (scripts/stubs). Covers input validation, field
 * whitelisting, role checks, money rules, and — the point of it — races:
 * the same action fired many times at once.
 *
 *   node --import tsx scripts/dev-db.ts &              # fresh, empty
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres DATABASE_POOL_SIZE=1 \
 *     npx tsx scripts/check-actions.ts
 *
 * Run it against an EMPTY database. It never runs against the live server.
 */

import Module from "node:module";
import path from "node:path";

/* ---- Route the few things that only work inside Next to stubs ------- */
const stubs = path.resolve(__dirname, "stubs");
const mod = Module as unknown as { _resolveFilename: (request: string, ...rest: unknown[]) => string };
const original = mod._resolveFilename;
mod._resolveFilename = function (request: string, ...rest: unknown[]) {
  if (request === "next/cache") return path.join(stubs, "next-cache.ts");
  if (request === "next/headers") return path.join(stubs, "next-headers.ts");
  if (request === "server-only") return path.join(stubs, "empty.ts");
  const resolved = original.call(this, request, ...rest);
  if (resolved.replace(/\\/g, "/").endsWith("/src/lib/auth/server.ts")) return path.join(stubs, "auth-server.ts");
  return resolved;
};

type Result<T = unknown> = { ok: true; data: T } | { ok: false; errorKey: string; detail?: string };

let passed = 0;
let failed = 0;
function t(name: string, ok: boolean, extra = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "  ok  " : "FAIL  "}${name}${!ok && extra ? "  -> " + extra : ""}`);
}

/** The people who sell and spend are real users, so records can point at them. */
const ids: Record<string, string> = {};

function as(role: string) {
  (globalThis as unknown as { __member: unknown }).__member = {
    user: { id: ids[role] ?? `u-${role}`, name: role },
    role,
    email: `${role}@test`,
  };
}

async function main() {
  const { getDb, closeDb } = await import("../src/lib/data/store");
  const { buildStockIndex, onHand } = await import("../src/lib/stock");
  const sales = await import("../src/app/actions/sales");
  const quotes = await import("../src/app/actions/quotes");
  const stock = await import("../src/app/actions/stock");
  const catalog = await import("../src/app/actions/catalog");
  const parties = await import("../src/app/actions/parties");
  const purchasing = await import("../src/app/actions/purchasing");
  const service = await import("../src/app/actions/service");
  const admin = await import("../src/app/actions/admin");

  const stockOf = async (itemId: string, warehouseId?: string) => onHand(buildStockIndex((await getDb()).stockMoves), itemId, warehouseId);
  const ok = <T>(r: Result<T>): T => {
    if (!r.ok) throw new Error(`expected ok, got ${r.errorKey} ${r.detail ?? ""}`);
    return r.data;
  };
  const today = new Date().toISOString().slice(0, 10);

  /* ---- Seed through the real actions (which tests them too) ------------ */
  as("owner");
  for (const role of ["accountant", "sales", "technician", "service_lead"]) {
    ids[role] = ok(await admin.saveUser(null, { name: role, email: `${role}@test.co`, phone: "", role, active: true } as never)) as string;
  }
  const db0 = await getDb();
  const wh = db0.warehouses[0].id;
  const w2 = ok(await stock.saveWarehouse(null, { nameAr: "مستودع 2", nameTr: "Depo 2", location: "", isDefault: false, active: true }));
  const itemInput = (sku: string, over: Record<string, unknown> = {}) => ({
    sku, nameAr: sku, nameTr: sku, itemType: "product" as const, categoryId: null, unit: "piece" as const,
    cost: 50, price: 100, taxRate: 20, minStock: 0, brand: "", model: "", barcode: "", fitsItemIds: [], notes: "", active: true, ...over,
  });
  const mkItem = async (sku: string, qty: number) => {
    const id = ok(await catalog.saveItem(null, itemInput(sku) as never));
    if (qty > 0) ok(await stock.adjustStock({ itemId: id, warehouseId: wh, qtyDelta: qty, date: today, note: "opening" }));
    return id;
  };
  const partyInput = (code: string) => ({
    code, name: `Party ${code}`, kind: "clinic" as const, contactPerson: "", phone: "", email: "", address: "", city: "",
    taxNumber: "", creditLimit: 0, notes: "", active: true,
  });
  const cust = ok(await parties.saveParty("customers", null, partyInput("C1") as never));
  const supp = ok(await parties.saveParty("suppliers", null, partyInput("S1") as never));

  let lineSeq = 0;
  const invInput = (itemId: string | null, qty: number, over: Record<string, unknown> = {}) => ({
    date: today, dueDate: today, customerId: cust, warehouseId: wh, currency: "USD", fxRate: 1,
    discountKind: "percent", discountValue: 0, notes: "",
    lines: [{ id: `line-${++lineSeq}`, itemId, description: "line", qty, unitPrice: 100, discountPercent: 0, taxRate: 20 }],
    ...over,
  });
  const mkInvoice = async (itemId: string | null, qty: number) => {
    as("sales");
    const id = ok(await sales.saveInvoice(null, invInput(itemId, qty) as never));
    as("owner");
    return id;
  };

  const finance = await import("../src/app/actions/finance");
  const payOn = (invoiceId: string, amount: number, over: Record<string, unknown> = {}) =>
    finance.savePayment(null, { date: today, direction: "in", partyType: "customer", partyId: cust, invoiceId, amount, currency: "USD", fxRate: 1, method: "cash", reference: "", note: "", ...over } as never);

  console.log("\nQuotes");
  {
    const item = await mkItem("QUOTED", 5);
    const input = (over: Record<string, unknown> = {}) => ({
      date: today, validUntil: "2099-01-01", customerId: cust, warehouseId: wh, currency: "USD", fxRate: 1,
      discountKind: "percent", discountValue: 10, notes: "with training",
      lines: [{ id: `q-line-${++lineSeq}`, itemId: item, description: "Chair", qty: 2, unitPrice: 90, discountPercent: 0, taxRate: 20 }],
      ...over,
    });
    const find = async (id: string) => (await getDb()).quotes.find((q) => q.id === id);
    as("sales");
    const id = ok(await quotes.saveQuote(null, input({ status: "accepted", invoiceId: "x", number: "HACK" }) as never));
    let row = (await find(id))!;
    t("a new quote is a draft with the server's number", row.status === "draft" && row.invoiceId === null && /^QT-\d{4}-0001$/.test(row.number));
    t("it is stored whole", row.lines.length === 1 && row.lines[0].unitPrice === 90 && row.validUntil === "2099-01-01" && row.discountValue === 10);
    t("no lines is refused", !(await quotes.saveQuote(null, input({ lines: [] }) as never)).ok);
    t("ending before it starts is refused", !(await quotes.saveQuote(null, input({ validUntil: "2020-01-01" }) as never)).ok);
    t("an unknown customer is refused", !(await quotes.saveQuote(null, input({ customerId: "nobody" }) as never)).ok);
    t("accepted cannot be set by hand", !(await quotes.setQuoteStatus(id, "accepted" as never)).ok);
    ok(await quotes.setQuoteStatus(id, "sent"));
    ok(await quotes.saveQuote(id, input({ notes: "changed" }) as never));
    t("editing a sent quote makes it a draft again", (await find(id))!.status === "draft");
    as("technician");
    t("a technician cannot touch someone else's quote", !(await quotes.saveQuote(id, input() as never)).ok && !(await quotes.invoiceQuote(id)).ok && !(await quotes.deleteQuote(id)).ok && !(await quotes.setQuoteStatus(id, "declined")).ok);
    const mine = ok(await quotes.saveQuote(null, input({ sellerId: ids.sales }) as never));
    t("a technician writes a quote in their own name only", (await find(mine))!.sellerId === ids.technician);
    const draft = ok(await quotes.invoiceQuote(mine));
    const made1 = (await getDb()).salesInvoices.find((i) => i.id === draft)!;
    t("their quote becomes their draft", made1.sellerId === ids.technician && made1.status === "draft");
    t("but they cannot issue it", !(await sales.issueInvoice(draft)).ok);
    as("accountant");
    t("the accountant issues it and the seller stays", (await sales.issueInvoice(draft)).ok && (await getDb()).salesInvoices.find((i) => i.id === draft)!.sellerId === ids.technician);
    ok(await sales.voidInvoice(draft));
    as("owner");
    for (const role of ["viewer"]) {
      as(role);
      t(`${role} cannot write or convert`, !(await quotes.saveQuote(null, input() as never)).ok && !(await quotes.invoiceQuote(id)).ok && !(await quotes.deleteQuote(id)).ok);
    }
    as("sales");
    ok(await quotes.setQuoteStatus(id, "sent"));
    const before = (await getDb()).salesInvoices.length;
    const made = await Promise.all(Array.from({ length: 5 }, () => quotes.invoiceQuote(id)));
    t("five presses make one invoice", made.filter((r) => r.ok).length === 1 && (await getDb()).salesInvoices.length === before + 1);
    const invoiceId = ok(made.find((r) => r.ok)!);
    row = (await find(id))!;
    const inv = (await getDb()).salesInvoices.find((i) => i.id === invoiceId)!;
    t("the quote is accepted and linked", row.status === "accepted" && row.invoiceId === invoiceId);
    t("the invoice is a draft with the same prices", inv.status === "draft" && inv.lines[0].unitPrice === 90 && inv.lines[0].qty === 2 && inv.discountValue === 10 && inv.customerId === cust);
    t("nothing left the stock", (await stockOf(item)) === 5);
    t("an accepted quote is closed", !(await quotes.saveQuote(id, input() as never)).ok && !(await quotes.setQuoteStatus(id, "declined")).ok && !(await quotes.deleteQuote(id)).ok);
    ok(await sales.deleteInvoice(invoiceId));
    row = (await find(id))!;
    t("deleting the draft invoice opens the quote again", row.status === "sent" && row.invoiceId === null);
    const again = ok(await quotes.invoiceQuote(id));
    ok(await sales.issueInvoice(again));
    t("issuing the invoice moves the stock", (await stockOf(item)) === 3);
    const other = ok(await quotes.saveQuote(null, input({ currency: "TRY", fxRate: 0.5 }) as never));
    const foreign = ok(await quotes.invoiceQuote(other));
    t("a currency with no listed rate keeps the rate on the quote", (await getDb()).salesInvoices.find((i) => i.id === foreign)!.fxRate === 0.5);
    const gone = ok(await quotes.saveQuote(null, input() as never));
    ok(await quotes.setQuoteStatus(gone, "declined"));
    t("a declined quote makes no invoice", !(await quotes.invoiceQuote(gone)).ok);
    ok(await quotes.deleteQuote(gone));
    t("it can be deleted", (await find(gone)) === undefined);
    as("owner");
  }

  console.log("\nInput: whitelisting and validation");
  {
    as("sales");
    const evil = invInput(null, 1, { status: "paid", number: "HACK-1", issuedAt: "2020-01-01T00:00:00.000Z", id: "evil", createdAt: "x" });
    const id = ok(await sales.saveInvoice(null, evil as never));
    let row = (await getDb()).salesInvoices.find((i) => i.id === id)!;
    t("a new invoice is a draft whatever the client says", row.status === "draft");
    t("its number comes from the server", /^INV-\d{4}-\d{4}$/.test(row.number) && row.number !== "HACK-1");
    t("a client-supplied id is ignored", id !== "evil");
    t("issuedAt cannot be forged", row.issuedAt === null);
    ok(await sales.saveInvoice(id, { ...evil, status: "paid", number: "HACK-2" } as never));
    row = (await getDb()).salesInvoices.find((i) => i.id === id)!;
    t("editing cannot promote a draft to paid or renumber it", row.status === "draft" && row.number !== "HACK-2");
    as("owner");
  }
  {
    const item = await mkItem("VAL-1", 5);
    const before = (await getDb()).stockMoves.length;
    const bad = async (label: string, p: Promise<Result>) => {
      const r = await p;
      t(label, !r.ok);
    };
    await bad("adjustStock rejects NaN", stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: NaN, date: today, note: "" }));
    await bad("adjustStock rejects Infinity", stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: Infinity, date: today, note: "" }));
    await bad("adjustStock rejects a string quantity", stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: "5" as never, date: today, note: "" }));
    await bad("adjustStock rejects a bad date", stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: 1, date: "2026-02-31", note: "" }));
    await bad("adjustStock rejects an unknown item", stock.adjustStock({ itemId: "nope", warehouseId: wh, qtyDelta: 1, date: today, note: "" }));
    await bad("transferStock rejects NaN", stock.transferStock({ itemId: item, fromWarehouseId: wh, toWarehouseId: w2, qty: NaN, date: today, note: "" }));
    t("none of those wrote a ledger row", (await getDb()).stockMoves.length === before);
    as("sales");
    await bad("an invoice line with NaN quantity is rejected", sales.saveInvoice(null, invInput(null, NaN) as never));
    await bad("a negative price is rejected", sales.saveInvoice(null, invInput(null, 1, { lines: [{ id: `line-${++lineSeq}`, itemId: null, description: "x", qty: 1, unitPrice: -5, discountPercent: 0, taxRate: 0 }] }) as never));
    await bad("an unknown customer is a result, not a crash", sales.saveInvoice(null, invInput(null, 1, { customerId: "nope" }) as never));
    as("owner");
    await bad("an order cannot be created as received", purchasing.saveOrder(null, { ...invInput(null, 1), supplierId: supp, expectedDate: today, status: "received" } as never));
    await bad("an unknown currency is rejected", admin.updateSettings({ baseCurrency: "BTC" } as never));
    await bad("an unknown role is rejected", admin.saveUser(null, { name: "x", email: "x@x", phone: "", role: "root", active: true } as never));
  }

  console.log("\nRoles");
  {
    const item = await mkItem("ROLE-1", 5);
    const inv = await mkInvoice(item, 1);
    as("technician");
    const own = ok(await sales.saveInvoice(null, invInput(null, 1) as never)) as string;
    t("a technician drafts an invoice", (await getDb()).salesInvoices.find((i) => i.id === own)!.sellerId === ids.technician);
    as("service_lead");
    t("another technician cannot edit or delete it", !(await sales.saveInvoice(own, invInput(null, 1) as never)).ok && !(await sales.deleteInvoice(own)).ok);
    as("sales");
    t("sales cannot give a sale to someone else", (await sales.saveInvoice(own, invInput(null, 1, { sellerId: ids.sales }) as never)).ok && (await getDb()).salesInvoices.find((i) => i.id === own)!.sellerId === ids.technician);
    as("accountant");
    t("the accountant can", (await sales.saveInvoice(own, invInput(null, 1, { sellerId: ids.sales }) as never)).ok && (await getDb()).salesInvoices.find((i) => i.id === own)!.sellerId === ids.sales);
    ok(await sales.deleteInvoice(own));
    as("technician");
    as("sales");
    t("sales cannot void", !(await sales.voidInvoice(inv)).ok);
    t("sales cannot record a payment", !(await payOn(inv, 1)).ok);
    t("sales cannot adjust stock", !(await stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: 1, date: today, note: "" })).ok);
    t("sales cannot edit the catalog", !(await catalog.saveItem(null, itemInput("NOPE") as never)).ok);
    as("accountant");
    const added = ok(await catalog.saveItem(null, itemInput("ACC-1") as never)) as string;
    t("the accountant adds an item and changes its price", (await catalog.saveItem(added, itemInput("ACC-1", { price: 77 }) as never)).ok &&
      (await getDb()).items.find((x) => x.id === added)!.price === 77);
    t("the accountant cannot delete an item", !(await catalog.deleteItem(added)).ok);
    t("the accountant cannot touch categories", !(await catalog.saveCategory(null, { nameAr: "x", nameTr: "", parentId: null, appliesTo: "both" } as never)).ok);
    t("the accountant cannot change settings", !(await admin.updateSettings({ companyName: "x" })).ok);
    as("sales");
    as("viewer");
    t("viewer cannot edit anything", !(await catalog.saveItem(null, itemInput("NOPE2") as never)).ok);
    as("service_lead");
    t("service lead can adjust stock", (await stock.adjustStock({ itemId: item, warehouseId: wh, qtyDelta: 1, date: today, note: "" })).ok);
    as(" ");
    (globalThis as unknown as { __member: unknown }).__member = null;
    t("signed out, nothing works", !(await catalog.saveItem(null, itemInput("NOPE3") as never)).ok);
    as("owner");
  }

  console.log("\nRaces: the same action fired at once");
  {
    // Issue the same invoice 8 times at once.
    const item = await mkItem("RACE-ISSUE", 10);
    const inv = await mkInvoice(item, 3);
    as("sales");
    const r = await Promise.all(Array.from({ length: 8 }, () => sales.issueInvoice(inv)));
    as("owner");
    t("double issue: exactly one call succeeds", r.filter((x) => x.ok).length === 1, `${r.filter((x) => x.ok).length} succeeded`);
    t("double issue: stock goes down once (10 -> 7)", (await stockOf(item)) === 7, `on hand ${await stockOf(item)}`);

    // Two invoices competing for the last units.
    const a = await mkInvoice(item, 5);
    const b = await mkInvoice(item, 5);
    as("sales");
    const c = await Promise.all([sales.issueInvoice(a), sales.issueInvoice(b)]);
    as("owner");
    t("last units: only one of two competing invoices issues", c.filter((x) => x.ok).length === 1);
    t("last units: stock never negative (7 -> 2)", (await stockOf(item)) === 2, `on hand ${await stockOf(item)}`);

    // Void the issued one 8 times at once.
    const issued = (await getDb()).salesInvoices.find((i) => i.id === (c[0].ok ? a : b))!;
    const v = await Promise.all(Array.from({ length: 8 }, () => sales.voidInvoice(issued.id)));
    t("double void: exactly one call succeeds", v.filter((x) => x.ok).length === 1);
    t("double void: stock returned once (2 -> 7)", (await stockOf(item)) === 7, `on hand ${await stockOf(item)}`);

    // Overdraw by concurrent adjustments.
    const adj = await mkItem("RACE-ADJ", 10);
    const ar = await Promise.all(Array.from({ length: 6 }, () => stock.adjustStock({ itemId: adj, warehouseId: wh, qtyDelta: -4, date: today, note: "" })));
    t("concurrent adjustments: only 2 of 6 fit in 10", ar.filter((x) => x.ok).length === 2);
    t("concurrent adjustments: stock ends at 2, not negative", (await stockOf(adj)) === 2, `on hand ${await stockOf(adj)}`);

    // Overdraw by concurrent transfers.
    const tr = await mkItem("RACE-TR", 10);
    const trr = await Promise.all(Array.from({ length: 6 }, () => stock.transferStock({ itemId: tr, fromWarehouseId: wh, toWarehouseId: w2, qty: 4, date: today, note: "" })));
    t("concurrent transfers: only 2 of 6 fit in 10", trr.filter((x) => x.ok).length === 2);
    t("concurrent transfers: source 2, destination 8", (await stockOf(tr, wh)) === 2 && (await stockOf(tr, w2)) === 8);

    // Receive the same order several times at once.
    const rc = await mkItem("RACE-RCV", 0);
    const po = ok(await purchasing.saveOrder(null, { ...invInput(rc, 5), supplierId: supp, expectedDate: today, status: "ordered" } as never));
    const rr = await Promise.all(Array.from({ length: 6 }, () => purchasing.receiveOrder(po, today)));
    t("double receive: exactly one call succeeds", rr.filter((x) => x.ok).length === 1);
    t("double receive: stock +5 once", (await stockOf(rc)) === 5, `on hand ${await stockOf(rc)}`);

    // Same SKU saved at once: no throw, one row.
    const same = await Promise.allSettled(Array.from({ length: 6 }, () => catalog.saveItem(null, itemInput("RACE-SKU") as never)));
    t("concurrent duplicate SKU: nothing throws", same.every((x) => x.status === "fulfilled"));
    t("concurrent duplicate SKU: only one item created", (await getDb()).items.filter((i) => i.sku === "RACE-SKU").length === 1);
  }

  console.log("\nAverage cost");
  {
    as("owner");
    const avg = await mkItem("AVG", 5); // five on the shelf at 50
    const costOf = async () => (await getDb()).items.find((i) => i.id === avg)!.cost;
    const order = async (qty: number, unitPrice: number, over: Record<string, unknown> = {}) => {
      const lines = invInput(avg, qty).lines.map((l) => ({ ...l, unitPrice }));
      return ok(await purchasing.saveOrder(null, { ...invInput(avg, qty), lines, supplierId: supp, expectedDate: today, status: "ordered", ...over } as never));
    };
    ok(await purchasing.receiveOrder(await order(5, 60), today));
    t("5 at 50 and 5 at 60 make 55", (await costOf()) === 55, `${await costOf()}`);

    const half = await order(10, 80, { discountKind: "percent", discountValue: 10, fxRate: 1 });
    const lineId = (await getDb()).purchaseOrders.find((o) => o.id === half)!.lines[0].id;
    ok(await purchasing.receiveOrder(half, today, { [lineId]: 5 }));
    // 10 at 55 and 5 at 72: the discount counts, and only what arrived.
    t("part of an order, after its discount", (await costOf()) === 60.67, `${await costOf()}`);
    const move = (await getDb()).stockMoves.find((m) => m.refId === half)!;
    t("the ledger keeps the price really paid", move.unitCost === 72, `${move.unitCost}`);

    const sold = await mkInvoice(avg, 1);
    as("owner");
    ok(await sales.issueInvoice(sold));
    ok(await purchasing.receiveOrder(await order(5, 200), today));
    const sale = (await getDb()).stockMoves.find((m) => m.refId === sold)!;
    t("a later delivery leaves the sale's cost alone", sale.unitCost === 60.67 && (await costOf()) > 60.67, `${sale.unitCost}`);
  }

  console.log("\nService jobs");
  {
    const part = await mkItem("SVC-PART", 10);
    const jobBase = {
      date: today, customerId: cust, machineItemId: null, machineLabel: "m", serialNo: "", reportedFault: "broken", diagnosis: "",
      status: "received", technicianId: null, laborCharge: 0, underWarranty: false, notes: "",
    };
    as("technician");
    const job = ok(await service.saveJob(null, { ...jobBase, parts: [{ id: "p1", itemId: part, qty: 2, unitPrice: 5, warehouseId: wh, consumed: true }] } as never));
    let row = (await getDb()).serviceJobs.find((j) => j.id === job)!;
    t("a part cannot be created already consumed", row.parts[0].consumed === false);
    const n = await Promise.all(Array.from({ length: 5 }, () => service.consumeParts(job)));
    t("double consume: stock deducted once (10 -> 8)", (await stockOf(part)) === 8, `on hand ${await stockOf(part)}`);
    t("double consume: no call failed", n.every((x) => x.ok));
    ok(await service.saveJob(job, { ...jobBase, parts: [{ id: "p1", itemId: part, qty: 2, unitPrice: 5, warehouseId: wh, consumed: false }] } as never));
    row = (await getDb()).serviceJobs.find((j) => j.id === job)!;
    t("a consumed part cannot be flipped back to unconsumed", row.parts[0].consumed === true);
    t("a consumed part cannot be removed or resized",
      !(await service.saveJob(job, { ...jobBase, parts: [{ id: "p1", itemId: part, qty: 9, unitPrice: 5, warehouseId: wh }] } as never)).ok);

    await Promise.all([service.updateJob(job, { diagnosis: "d1" }), service.updateJob(job, { notes: "n1" }), service.updateJob(job, { laborCharge: 7 })]);
    row = (await getDb()).serviceJobs.find((j) => j.id === job)!;
    t("three people editing different fields at once all keep their edit", row.diagnosis === "d1" && row.notes === "n1" && row.laborCharge === 7);
    t("a one-field edit leaves the parts alone", row.parts.length === 1 && row.parts[0].consumed === true);
    await service.updateJob(job, { number: "HACK", invoiceId: "x", closedAt: "2020-01-01" } as never);
    const after = (await getDb()).serviceJobs.find((j) => j.id === job)!;
    t("a one-field edit cannot touch server-owned fields", after.number === row.number && !after.invoiceId && !after.closedAt);
    t("a one-field edit cannot remove a consumed part", !(await service.updateJob(job, { parts: [] })).ok);
    t("the fault cannot be emptied", !(await service.updateJob(job, { reportedFault: " " })).ok);
    await Promise.all([service.updateJob(job, { custom: { x_aaaa: "red" } }), service.updateJob(job, { custom: { x_bbbb: 4 } }), service.updateJob(job, { custom: { x_cccc: true } })]);
    let own = (await getDb()).serviceJobs.find((j) => j.id === job)!.custom;
    t("the owner's own fields are stored, and saving one keeps the others", own?.x_aaaa === "red" && own?.x_bbbb === 4 && own?.x_cccc === true, JSON.stringify(own));
    ok(await service.updateJob(job, { custom: { x_aaaa: null } }));
    own = (await getDb()).serviceJobs.find((j) => j.id === job)!.custom;
    t("a cleared field is removed", own !== undefined && !("x_aaaa" in own) && own.x_bbbb === 4);
    t("a made-up field id is refused", !(await service.updateJob(job, { custom: { evil: 1 } })).ok);
    ok(await service.updateJob(job, { status: "delivered" }));
    t("delivering a job closes it", Boolean((await getDb()).serviceJobs.find((j) => j.id === job)!.closedAt));
    as("viewer");
    t("a viewer cannot edit a job", !(await service.updateJob(job, { notes: "x" })).ok);
    as("owner");
  }

  console.log("\nA repair part leaves stock once");
  {
    const workflow = await import("../src/app/actions/service-workflow");
    as("owner");
    const find = async (id: string) => (await getDb()).serviceJobs.find((j) => j.id === id)!;
    const lines = async (id: string) => (await getDb()).salesInvoices.find((i) => i.id === id)!.lines;
    const billed = async (job: string) => {
      as("sales");
      const id = ok(await workflow.invoiceJob(job));
      as("owner");
      return id;
    };
    const repair = async (item: string) =>
      ok(await service.saveJob(null, {
        date: today, customerId: cust, machineItemId: null, machineLabel: "m", serialNo: "", reportedFault: "f", diagnosis: "",
        status: "received", technicianId: null, laborCharge: 0, underWarranty: false, notes: "",
        parts: [{ id: crypto.randomUUID(), itemId: item, qty: 2, unitPrice: 50, warehouseId: wh }],
      } as never));

    const a = await mkItem("ONCE-A", 10);
    const jobA = await repair(a);
    const invA = await billed(jobA);
    t("a part still on the shelf is on the invoice as an item", (await lines(invA))[0].itemId === a);
    ok(await service.consumeParts(jobA));
    const [line] = await lines(invA);
    t("taking it leaves the line and its price, without the item", line.itemId === null && line.qty === 2 && line.unitPrice === 50);
    ok(await sales.issueInvoice(invA));
    t("invoice, take, issue: 10 -> 8", (await stockOf(a)) === 8, `on hand ${await stockOf(a)}`);
    ok(await sales.voidInvoice(invA));
    t("cancelling keeps what the repair itself took", (await stockOf(a)) === 8 && (await find(jobA)).parts[0].consumed);

    const b = await mkItem("ONCE-B", 10);
    const jobB = await repair(b);
    const invB = await billed(jobB);
    ok(await sales.issueInvoice(invB));
    t("issuing marks the repair's part as taken", (await find(jobB)).parts[0].consumed);
    ok(await service.consumeParts(jobB));
    t("invoice, issue, take: 10 -> 8", (await stockOf(b)) === 8, `on hand ${await stockOf(b)}`);
    ok(await sales.voidInvoice(invB));
    t("cancelling gives it back, to the shelf and to the repair", (await stockOf(b)) === 10 && !(await find(jobB)).parts[0].consumed);
    ok(await service.consumeParts(jobB));
    t("and it can then be taken once", (await stockOf(b)) === 8, `on hand ${await stockOf(b)}`);

    const c = await mkItem("ONCE-C", 10);
    const jobC = await repair(c);
    const invC = await billed(jobC);
    ok(await sales.saveInvoice(invC, { ...invInput(c, 3), lines: (await lines(invC)).map((l) => ({ ...l, qty: 3 })) } as never));
    ok(await service.consumeParts(jobC));
    t("an invoice for more than was fitted keeps the rest as an item", (await lines(invC)).map((l) => `${l.itemId === c}:${l.qty}`).join() === "false:2,true:1");
    ok(await sales.issueInvoice(invC));
    t("fitted 2 of 3 sold: 10 -> 7", (await stockOf(c)) === 7, `on hand ${await stockOf(c)}`);

    const d = await mkItem("ONCE-D", 10);
    const jobD = await repair(d);
    const invD = await billed(jobD);
    ok(await sales.saveInvoice(invD, { ...invInput(d, 1), lines: (await lines(invD)).map((l) => ({ ...l, qty: 1 })) } as never));
    ok(await sales.issueInvoice(invD));
    t("an invoice for fewer leaves the rest to the repair", (await find(jobD)).parts.map((p) => `${p.consumed}:${p.qty}`).join() === "true:1,false:1");
    ok(await service.consumeParts(jobD));
    t("sold 1, took 1: 10 -> 8", (await stockOf(d)) === 8, `on hand ${await stockOf(d)}`);
  }

  console.log("\nMoney");
  {
    const inv = await mkInvoice(null, 3); // 3 x 100 + 20% = 360
    as("sales");
    ok(await sales.issueInvoice(inv));
    t("sales cannot change a frozen conversion rate after issue",
      !(await sales.setInvoiceBilling(inv, { billingRegion: "SY", documentType: "export", localCurrency: "SYP", localRate: 9999 })).ok);
    as("owner");
    t("an owner can", (await sales.setInvoiceBilling(inv, { billingRegion: "SY", documentType: "export", localCurrency: "SYP", localRate: 9999 })).ok);
    const pay = (amount: number) => payOn(inv, amount);
    t("paying more than is owed is refused", (await pay(500)).ok === false);
    t("NaN payment is refused", (await pay(NaN)).ok === false);
    const pr = await Promise.all([pay(200), pay(200)]);
    t("two payments of 200 against 360: one fits, one is refused", pr.filter((x) => x.ok).length === 1);
    t("paying the exact remainder works", (await pay(160)).ok);
    const final = (await getDb()).salesInvoices.find((i) => i.id === inv)!;
    t("the invoice is then paid", final.status === "paid", final.status);
    t("and nothing more can be paid", (await pay(1)).ok === false);
  }

  console.log("\nBoard order");
  {
    const { jobArrivals } = await import("@/lib/audit");
    as("owner");
    const job = (await getDb()).serviceJobs.find((j) => j.status !== "in_progress" && !j.invoiceId)!;
    const service = await import("@/app/actions/service");
    const before = (await jobArrivals())[job.id] ?? "";
    await service.updateJob(job.id, { notes: "order check" });
    t("editing a note does not move a card up", ((await jobArrivals())[job.id] ?? "") === before);
    await service.updateJob(job.id, { status: "in_progress" });
    const all = await jobArrivals();
    t("changing stage makes it the newest arrival", all[job.id] > before && Object.values(all).every((at) => at <= all[job.id]));
  }

  console.log("\nCash box");
  {
    const cash = await import("../src/app/actions/cash");
    const { cashBalances } = await import("../src/lib/cash");
    const bal = async (code: string) => cashBalances(await getDb()).find((b) => b.currency === code)?.amount ?? 0;
    as("accountant");
    ok(await cash.saveRates([{ code: "USD", rate: 1 }, { code: "SYP", rate: 1 / 157 }] as never));
    t("the accountant sets a rate, to full precision", Math.abs((await getDb()).settings.currencies.find((c) => c.code === "SYP")!.rate * 157 - 1) < 1e-9);
    t("and nothing else in settings", !(await admin.updateSettings({ companyName: "x" })).ok);
    const start = await bal("USD");
    ok(await cash.moveCash({ date: today, kind: "in", currency: "USD", amount: 500, note: "opening" }));
    ok(await cash.moveCash({ date: today, kind: "out", currency: "USD", amount: 100, note: "to the bank" }));
    ok(await cash.exchangeCash({ date: today, from: "USD", fromAmount: 100, to: "SYP", toAmount: 15700, note: "" }));
    t("in, out and exchange add up, each currency apart", (await bal("USD")) === start + 300 && (await bal("SYP")) === 15700);
    const spend = { date: today, category: "transport", amount: 1700, currency: "SYP", fxRate: 1 / 157, method: "cash", description: "taxi", spentById: ids.technician };
    const exp = ok(await finance.saveExpense(null, spend as never));
    ok(await finance.saveExpense(null, { ...spend, method: "bank" } as never));
    t("a cash expense leaves the box, a bank one does not", (await bal("SYP")) === 14000);
    t("who spent it is kept", (await getDb()).expenses.find((e) => e.id === exp)!.spentById === ids.technician);
    t("an unknown spender is refused", !(await finance.saveExpense(null, { ...spend, spentById: "nobody" } as never)).ok);
    t("a count writes the difference", ok(await cash.countCash({ currency: "SYP", counted: 13900, note: "" })) === -100 && (await bal("SYP")) === 13900);
    t("a count that matches is kept with no difference", ok(await cash.countCash({ currency: "SYP", counted: 13900, note: "" })) === 0);
    await Promise.all(Array.from({ length: 4 }, () => cash.countCash({ currency: "SYP", counted: 20000, note: "" })));
    t("four counts at once do not add up", (await bal("SYP")) === 20000);
    const inv = await mkInvoice(null, 1);
    ok(await sales.issueInvoice(inv));
    as("accountant");
    const statusOf = async (id: string) => (await getDb()).salesInvoices.find((i) => i.id === id)!.status;
    t("a dollar invoice cannot be overpaid in pounds", !(await payOn(inv, 18900, { currency: "SYP", fxRate: 1 / 157 })).ok);
    const paid = ok(await payOn(inv, 18840, { currency: "SYP", fxRate: 1 / 157 })) as string;
    t("a dollar invoice is settled in pounds", (await statusOf(inv)) === "paid");
    const p = (await getDb()).payments.find((x) => x.id === paid)!;
    ok(await finance.savePayment(paid, { ...p, note: "corrected" } as never));
    t("correcting a payment keeps it on its invoice", (await getDb()).payments.find((x) => x.id === paid)!.invoiceId === inv);
    ok(await finance.savePayment(paid, { ...p, invoiceId: null } as never));
    t("taking it off the invoice opens the invoice again", (await statusOf(inv)) === "issued");
    ok(await finance.deletePayment(paid));
    const half = (await getDb()).cashEntries.find((c) => c.kind === "exchange")!;
    ok(await cash.deleteCashEntry(half.id));
    t("both halves of an exchange go together", !(await getDb()).cashEntries.some((c) => c.kind === "exchange"));
    t("an exchange needs two currencies", !(await cash.exchangeCash({ date: today, from: "USD", fromAmount: 1, to: "USD", toAmount: 1, note: "" })).ok);
    t("bad amounts are refused", !(await cash.moveCash({ date: today, kind: "out", currency: "USD", amount: -5, note: "x" })).ok);
    for (const role of ["sales", "technician", "viewer"]) {
      as(role);
      t(`${role} cannot touch the cash box or the rates`, !(await cash.moveCash({ date: today, kind: "in", currency: "USD", amount: 5, note: "x" })).ok && !(await cash.countCash({ currency: "USD", counted: 5, note: "" })).ok && !(await cash.saveRates([{ code: "SYP", rate: 1 }] as never)).ok);
    }
    as("owner");
    t("a person who sold something is archived, not deleted", ok(await admin.deleteUser(ids.technician)) === "archived");
  }

  console.log("\nSettings");
  {
    t("a valid settings patch is saved", (await admin.updateSettings({ companyName: "Dentec Test" })).ok);
    t("extra keys are ignored, not stored", (await admin.updateSettings({ companyName: "Dentec Test", updatedAt: "1999", evil: "x" } as never)).ok &&
      !("evil" in (await getDb()).settings));
  }

  console.log("\nCard template, colour, customers");
  {
    as("owner");
    const card = { title: "What broke?", fields: [{ id: "x_shelf", type: "choice", label: "Shelf", options: ["A", "B"], onCard: true }, { id: "status", hidden: true }], stages: { done: "Ready!" } };
    t("a card template is saved", (await admin.updateSettings({ jobCard: card } as never)).ok);
    const saved = (await getDb()).settings.jobCard!;
    t("the status field cannot be hidden", saved.fields.length === 2 && !saved.fields[1].hidden && saved.stages?.done === "Ready!");
    t("an unnamed field is refused", !(await admin.updateSettings({ jobCard: { fields: [{ id: "x_abcd", type: "text", label: " " }] } } as never)).ok);
    t("an unknown field is refused", !(await admin.updateSettings({ jobCard: { fields: [{ id: "evil" }] } } as never)).ok);
    t("a colour is saved", (await admin.updateSettings({ accent: "#0f766e" })).ok && (await getDb()).settings.accent === "#0f766e");
    t("anything but a colour is refused", !(await admin.updateSettings({ accent: "red}</" })).ok);
    as("technician");
    t("a technician cannot change the template or colour", !(await admin.updateSettings({ jobCard: card } as never)).ok && !(await admin.updateSettings({ accent: "#15803d" })).ok);
    as("owner");
    await Promise.all([parties.updateParty("customers", cust, { phone: "111" }), parties.updateParty("customers", cust, { city: "Homs" })]);
    const c = (await getDb()).customers.find((x) => x.id === cust)!;
    t("two edits to one customer both stay", c.phone === "111" && c.city === "Homs");
    t("a customer's name cannot be emptied", !(await parties.updateParty("customers", cust, { name: " " })).ok);
    const twin = ok(await parties.saveParty("customers", null, partyInput("C9") as never));
    t("a code already in use is refused", !(await parties.updateParty("customers", twin, { code: "c1" })).ok);
    as("viewer");
    t("a viewer cannot edit a customer", !(await parties.updateParty("customers", cust, { city: "x" })).ok);
  }

  console.log("\nThe bell");
  {
    const { listAudit } = await import("../src/lib/audit");
    const { bellEvents, BELL_COLLECTIONS } = await import("../src/lib/bell");
    const { translatorFor } = await import("../src/lib/i18n");
    const bell = await import("../src/app/actions/bell");
    const hear = async (role: string) =>
      bellEvents(
        await listAudit({ collections: BELL_COLLECTIONS, since: "2000-01-01T00:00:00Z", limit: 200 }),
        await getDb(),
        { id: ids[role] ?? `u-${role}`, role: role as never },
        "en",
        translatorFor("en"),
      );
    const money = (e: { href: string }) => e.href.startsWith("/accounting");
    t("the accountant hears about money", (await hear("accountant")).some(money));
    for (const role of ["technician", "sales", "service_lead"]) {
      t(`${role} never hears about money`, !(await hear(role)).some(money));
    }
    t("nobody hears about what they did", (await listAudit({ actorId: ids.owner ?? "u-owner", limit: 200 })).every((r) => r.id !== undefined) &&
      !(await hear("owner")).some((e) => e.text.includes("owner recorded")));
    if (ids.technician) {
      as("technician");
      t("opening the bell is remembered", (await bell.markBellSeen()).ok && (await bell.markBellSeen()).ok);
    }
    as("owner");
    t("the main currency is fixed once there are amounts", !(await admin.updateSettings({ baseCurrency: "EUR" })).ok);
  }

  await closeDb();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error("ERROR", e);
  process.exit(1);
});
