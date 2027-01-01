/**
 * A self-contained check over the pure billing and localisation logic:
 * Arabic counted-noun agreement, Turkish VKN/TCKN check digits, per-band VAT
 * totals, document-type resolution, compliance gaps, and the UBL-TR payloads.
 *
 * The project has no test runner, so this is deliberately dependency-free —
 * `npm run check` compiles it and runs it. It exists because these rules are
 * the kind that look right and are wrong: the VKN check digit was off by one
 * position for its first draft, and nothing on screen would have shown it.
 */

import { isValidVkn, vknCheckDigit, isValidTckn, complianceIssues, formatPlate, resolveDocumentType } from "../src/lib/billing/region";
import { formatArabicPlural, formatArabicDuration, AR_NOUNS, countedNoun, countedPhrase } from "../src/lib/plural";
import { buildUblPayload } from "../src/lib/billing/ubl-tr";
import { computeTotals, taxBreakdown } from "../src/lib/money";
import { compareNames } from "../src/lib/sort";
import { moneyFlow, moneyMetrics, repairsNow } from "../src/lib/manager";
import { profitByMonth, salesBy } from "../src/lib/reports";
import { averageCost } from "../src/lib/costs";
import { cashMove, expensesByType, forgottenRepairs, unpaidInvoices } from "../src/lib/accountant";
import { openQuotes, quoteState } from "../src/lib/quotes";
import { fold, found, openDrafts, quietCustomers, sellable } from "../src/lib/sales";
import { nextStage, technicianDay } from "../src/lib/technician";
import type { Database, Customer, SalesInvoice, Settings, Item } from "../src/lib/data/types";

let fails = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fails++; console.log("FAIL", label, "got", JSON.stringify(got), "want", JSON.stringify(want)); }
  else console.log("  ok ", label, "=", JSON.stringify(got));
};

console.log("\n-- Arabic plurals --");
eq("0 days", formatArabicPlural(0, AR_NOUNS.day), "أيام");
eq("1 day", formatArabicPlural(1, AR_NOUNS.day), "يوم");
eq("2 days", formatArabicPlural(2, AR_NOUNS.day), "يومين");
eq("6 days", formatArabicPlural(6, AR_NOUNS.day), "أيام");
eq("11 days", formatArabicPlural(11, AR_NOUNS.day), "يوم");
eq("13 days", formatArabicPlural(13, AR_NOUNS.day), "يوم");
eq("100 days", formatArabicPlural(100, AR_NOUNS.day), "يوم");
eq("103 days", formatArabicPlural(103, AR_NOUNS.day), "أيام");
eq("7 invoices", formatArabicPlural(7, AR_NOUNS.invoice), "فواتير");
eq("duration 6", formatArabicDuration(6), "6 أيام");
eq("duration 1", formatArabicDuration(1), "يوم واحد");
eq("tr locale", countedNoun("tr", "day", 6), "gün");

// The counted PHRASE, which is what the UI actually renders. 1 and 2 must not
// print their numeral — the noun form already carries the count, and
// "منذ 2 يومين" reads as "two two-days".
eq("phrase 1", countedPhrase("ar", "day", 1), "يوم");
eq("phrase 2", countedPhrase("ar", "day", 2), "يومين");
eq("phrase 6", countedPhrase("ar", "day", 6), "6 أيام");
eq("phrase 13", countedPhrase("ar", "day", 13), "13 يوم");
eq("phrase 1 invoice", countedPhrase("ar", "invoice", 1), "فاتورة");
eq("phrase 7 invoices", countedPhrase("ar", "invoice", 7), "7 فواتير");
eq("phrase tr keeps numeral", countedPhrase("tr", "day", 2), "2 gün");
eq("phrase en 1", countedPhrase("en", "day", 1), "1 day");
eq("phrase en many", countedPhrase("en", "invoice", 7), "7 invoices");
eq("phrase tr 1", countedPhrase("tr", "invoice", 1), "1 fatura");

console.log("\n-- Turkish identifiers --");
const goodVkn = "382019947" + vknCheckDigit("382019947");
eq("generated VKN validates", isValidVkn(goodVkn), true);
eq("single-digit corruption caught", isValidVkn(goodVkn.slice(0,9) + ((Number(goodVkn[9])+1)%10)), false);
// A check digit must catch any single-digit typo anywhere in the number.
let missed = 0;
for (let pos = 0; pos < 9; pos++) for (let d = 0; d <= 9; d++) {
  if (Number(goodVkn[pos]) === d) continue;
  const typo = goodVkn.slice(0,pos) + d + goodVkn.slice(pos+1);
  if (isValidVkn(typo)) missed++;
}
// The GİB algorithm collapses two different intermediate values onto 9, so
// it catches ~98 % of single-digit typos rather than all of them. That is the
// real algorithm's behaviour, not a defect here — the test pins the property
// we actually have so a future rewrite cannot quietly make it worse.
eq("catches nearly every single-digit typo", missed <= 2, true);
eq("VKN wrong length", isValidVkn("38201994"), false);
eq("TCKN valid", isValidTckn("10000000146"), true);
eq("TCKN leading zero", isValidTckn("01234567890"), false);
eq("plate", formatPlate("34abc123"), "34 ABC 123");

console.log("\n-- Tax bands --");
const lines = [
  { id: "l1", itemId: "i1", description: "Chair", qty: 1, unitPrice: 1000, discountPercent: 0, taxRate: 20 },
  { id: "l2", itemId: "i2", description: "Kit",   qty: 2, unitPrice: 100,  discountPercent: 0, taxRate: 10 },
];
const totals = computeTotals(lines, "percent", 10);
eq("subtotal", totals.subtotal, 1200);
eq("discount", totals.discount, 120);
eq("net", totals.net, 1080);
eq("bands", taxBreakdown(lines, totals), [
  { rate: 10, taxable: 180, tax: 18 },
  { rate: 20, taxable: 900, tax: 180 },
]);
eq("total", totals.total, 1278);

console.log("\n-- Compliance + UBL --");
const settings = { companyName: "Dentec", companyNameTr: "Dentec", address: "A", phone: "P", email: "E", taxNumber: "3820199471" } as Settings;
const customer = {
  id: "cu1", name: "Klinik", address: "Addr", city: "İstanbul", taxNumber: "",
  billingRegion: "TR",
  turkey: { taxIdKind: "vkn", taxId: goodVkn, taxOffice: "Beyoğlu", tradeRegistryNo: "1-1", gibAlias: "urn:mail:defaultpk@x.com", eInvoiceUser: true, mersisNo: "M" },
} as unknown as Customer;
const invoice = {
  id: "inv1", number: "INV-2026-0001", date: "2026-01-15", dueDate: "2026-02-15",
  customerId: "cu1", currency: "TRY", fxRate: 1, status: "issued", issuedAt: "2026-01-15T10:00:00Z",
  discountKind: "percent", discountValue: 10, lines, notes: "", billingRegion: "TR",
} as unknown as SalesInvoice;

eq("doc type", resolveDocumentType(invoice, customer), "e_fatura");
eq("no issues", complianceIssues(invoice, customer), []);

const noAlias = { ...customer, turkey: { ...customer.turkey!, gibAlias: "" } };
eq("missing alias", complianceIssues(invoice, noAlias).map(i => i.code), ["missingGibAlias"]);

const badRate = { ...invoice, lines: [{ ...lines[0], taxRate: 18 }] };
eq("illegal KDV", complianceIssues(badRate, customer).map(i => i.code), ["invalidKdv"]);

const items = new Map<string, Item>([["i1", { id: "i1", sku: "CHR-1", unit: "piece", brand: "Runyes", model: "U200", nameAr: "كرسي", nameTr: "Koltuk" } as Item]]);
const payload = buildUblPayload({ invoice, customer, settings, items, serials: { l1: "SN-4471" } });
eq("payload kind", payload.kind, "invoice");
eq("profile", payload.profile, "TICARIFATURA");
const doc = payload.document as any;
eq("customization", doc.CustomizationID, "TR1.2");
eq("buyer VKN", doc.AccountingCustomerParty.Party.PartyIdentification[0].ID, { schemeID: "VKN", value: goodVkn });
eq("vergi dairesi", doc.AccountingCustomerParty.Party.PartyTaxScheme.TaxScheme.Name, "Beyoğlu");
eq("tax subtotals", doc.TaxTotal.TaxSubtotal.map((x: any) => [x.Percent, x.TaxAmount.value]), [[10, 18], [20, 180]]);
eq("payable", doc.LegalMonetaryTotal.PayableAmount.value, 1278);
eq("serial", doc.InvoiceLine[0].Item.ItemInstance, [{ SerialID: "SN-4471" }]);
eq("no fx block for TRY", doc.PricingExchangeRate, undefined);

const usd = { ...invoice, currency: "USD", fxRate: 34.5 } as SalesInvoice;
eq("fx block for USD", (buildUblPayload({ invoice: usd, customer, settings, items }).document as any).PricingExchangeRate?.CalculationRate, 34.5);

const irsaliye = { ...invoice, documentType: "e_irsaliye", dispatch: { vehiclePlate: "34ABC123", driverName: "Mehmet Ali Yıldız", driverTckn: "10000000146", carrierName: "Kargo", carrierTaxId: "3820199471", dispatchedAt: "2026-01-16T08:30:00Z", deliveryAddress: "Depo" } } as unknown as SalesInvoice;
const dp = buildUblPayload({ invoice: irsaliye, customer, settings, items });
eq("despatch kind", dp.kind, "despatch");
const dd = dp.document as any;
eq("plate", dd.Shipment.ShipmentStage[0].TransportMeans.RoadTransport.LicensePlateID, "34ABC123");
eq("driver split", [dd.Shipment.ShipmentStage[0].DriverPerson[0].FirstName, dd.Shipment.ShipmentStage[0].DriverPerson[0].FamilyName], ["Mehmet Ali", "Yıldız"]);
eq("despatch date", dd.Shipment.Delivery.Despatch.ActualDespatchDate, "2026-01-16");
eq("despatch time", dd.Shipment.Delivery.Despatch.ActualDespatchTime, "08:30:00");
eq("no money on despatch", (dd as any).LegalMonetaryTotal, undefined);

console.log("\n-- Manager's dashboard --");
const line = (itemId: string | null, qty: number, unitPrice: number) => ({ id: "l", itemId, description: "", qty, unitPrice, discountPercent: 0, taxRate: 10 });
const bill = (id: string, date: string, status: string, itemId: string | null, qty: number, price: number) =>
  ({ id, date, status, fxRate: 1, currency: "USD", discountKind: "percent", discountValue: 0, lines: [line(itemId, qty, price)] });
const shop = {
  items: [{ id: "chair", itemType: "product", cost: 600 }, { id: "bulb", itemType: "spare_part", cost: 5, price: 20 }],
  salesInvoices: [
    bill("a", "2026-02-03", "issued", "chair", 1, 1000),
    bill("b", "2026-02-20", "issued", "bulb", 2, 20),
    bill("c", "2026-03-02", "issued", null, 1, 100),
    bill("d", "2026-03-02", "draft", "chair", 1, 9999),
  ],
  stockMoves: [],
  payments: [{ id: "p", date: "2026-03-01", direction: "in", partyType: "customer", partyId: "x", invoiceId: "a", amount: 500, fxRate: 1 }],
  purchaseOrders: [],
  expenses: [{ id: "e", date: "2026-03-01", category: "rent", amount: 300, fxRate: 1 }],
  serviceJobs: [
    { id: "j1", date: "2026-03-01", status: "in_progress", technicianId: "t", laborCharge: 50, parts: [{ itemId: "bulb", qty: 1, unitPrice: 20 }], underWarranty: false, invoiceId: null, closedAt: null },
    { id: "j2", date: "2026-02-28", status: "delivered", technicianId: "t", laborCharge: 0, parts: [], underWarranty: false, invoiceId: "c", closedAt: "2026-03-02T10:00:00Z" },
  ],
  users: [{ id: "t", active: true, role: "technician" }],
} as unknown as Database;
const total = (rows: { value: number }[]) => Math.round(rows.reduce((s, r) => s + r.value, 0) * 100) / 100;
const good = moneyFlow(shop, "2026-02-01", "2026-02-28");
eq("profit", good.profit, 430);
eq("in equals out", total(good.sources), total(good.uses));
const bad = moneyFlow(shop, "2026-03-01", "2026-03-31");
eq("repair income, loss shown", bad.sources, [{ key: "repairs", value: 110 }, { key: "loss", value: 200 }]);
eq("loss balances", total(bad.sources), total(bad.uses));
eq("empty period", moneyFlow(shop, "2020-01-01", "2020-01-31").uses, []);
const figures = moneyMetrics(shop, 3, "2026-03-05");
eq("sales by month", figures[0].months.map((m) => m.value), [0, 1144, 110]);
eq("same days last month", Math.round(figures[0].change!), -90);
eq("owed at month ends", figures[2].months.map((m) => m.value), [0, 1144, 754]);
const bench = repairsNow(shop, { j1: "2026-03-02T09:00:00Z" }, "2026-03-10");
eq("stuck", bench.stuck.map((x) => [x.job.id, x.days]), [["j1", 8]]);
eq("load", bench.team, [{ userId: "t", open: 1, stuck: 1, finished: 1 }]);
eq("stage value", bench.stages[3], { status: "in_progress", count: 1, value: 70 });

console.log("\n-- Accountant's dashboard --");
const till = {
  ...shop,
  payments: [
    ...shop.payments.map((p) => ({ ...p, method: "cash" })),
    { id: "q", date: "2026-03-02", direction: "out", partyType: "supplier", partyId: "s", invoiceId: null, amount: 120, fxRate: 1, method: "bank" },
  ],
  expenses: shop.expenses.map((e) => ({ ...e, method: "cash" })),
  salesInvoices: shop.salesInvoices.map((i) => ({ ...i, dueDate: i.id === "a" ? "2026-03-05" : "2026-03-20" })),
  serviceJobs: [
    ...shop.serviceJobs,
    { ...shop.serviceJobs[0], id: "j3", status: "delivered" },
    { ...shop.serviceJobs[0], id: "j4", status: "done", underWarranty: true },
    { ...shop.serviceJobs[0], id: "j5", status: "done", laborCharge: 0, parts: [], date: "2026-03-04" },
  ],
} as unknown as Database;
eq("cash moved", cashMove(till, "2026-03-01", "2026-03-31"), {
  in: 500, out: 420, net: 80, methods: [{ method: "cash", in: 500, out: 300 }, { method: "bank", in: 0, out: 120 }],
});
eq("no movement", cashMove(till, "2026-03-09", "2026-03-09"), { in: 0, out: 0, net: 0, methods: [] });
eq("who must pay", unpaidInvoices(till, "2026-03-10").map((r) => [r.invoice.id, r.amount, r.late]), [["a", 600, 5], ["c", 110, -10], ["b", 44, -10]]);
eq("forgotten repairs", forgottenRepairs(till).map((r) => [r.job.id, r.value]), [["j3", 70], ["j5", 0]]);
eq("expenses by type", expensesByType(till, "2026-03-01", "2026-03-31"), [{ category: "rent", value: 300 }]);

console.log("\n-- Technician's page --");
const card = (id: string, status: string, date: string, technicianId: string | null, part?: [string, number, boolean?]) => ({
  id, status, date, technicianId, laborCharge: 0,
  parts: part ? [{ itemId: part[0], qty: part[1], consumed: part[2] ?? false, warehouseId: "w", unitPrice: 9 }] : [],
});
const bay = {
  items: [{ id: "bulb", itemType: "spare_part" }, { id: "pump", itemType: "spare_part" }, { id: "hose", itemType: "spare_part" }, { id: "chair", itemType: "product" }],
  stockMoves: [{ id: "m", itemId: "bulb", warehouseId: "w", qtyDelta: 2 }],
  purchaseOrders: [
    { status: "partial", expectedDate: "2026-03-09", lines: [{ itemId: "hose", qty: 5, receivedQty: 5 }, { itemId: "bulb", qty: 4, receivedQty: 1 }, { itemId: "chair", qty: 1 }] },
    { status: "ordered", expectedDate: "2026-03-12", lines: [{ itemId: "pump", qty: 2, unitPrice: 77 }] },
    { status: "draft", expectedDate: "2026-03-01", lines: [{ itemId: "hose", qty: 9 }] },
  ],
  serviceJobs: [
    card("wait", "awaiting_parts", "2026-01-01", "t", ["pump", 1]),
    card("hose", "diagnosed", "2026-01-02", "t", ["hose", 3]),
    card("new", "received", "2026-02-02", "t"),
    card("hand", "in_progress", "2026-02-10", "t", ["bulb", 1]),
    card("ready", "done", "2026-01-01", "t"),
    card("free", "received", "2025-12-01", null),
    card("other", "received", "2025-12-01", "u"),
  ],
} as unknown as Database;
const day = technicianDay(bay, "t", {});
eq("in hand", [day.current?.job.id, day.current?.parts], ["hand", [{ itemId: "bulb", qty: 1, state: "ready" }]]);
eq("next, blocked later, nobody's last", day.next.map((x) => x.job.id), ["new", "wait", "hose", "free"]);
eq("ready", day.ready, 1);
eq("parts", day.parts.map((p) => [p.itemId, p.qty, p.expected, p.jobs.map((j) => j.id)]), [
  ["hose", 3, null, ["hose"]], ["pump", 2, "2026-03-12", ["wait"]], ["bulb", 3, "2026-03-09", []],
]);
const two = { ...bay, serviceJobs: [...bay.serviceJobs, card("hand2", "in_progress", "2026-02-01", "t")] } as unknown as Database;
eq("the last one started is in hand", [
  technicianDay(two, "t", { hand: "2026-02-11T08:00:00Z", hand2: "2026-02-12T08:00:00Z" }).current?.job.id,
  technicianDay(two, "t", { hand: "2026-02-13T08:00:00Z", hand2: "2026-02-12T08:00:00Z" }).current?.job.id,
], ["hand2", "hand"]);
eq("only blocked work: nothing in hand", technicianDay({ ...bay, serviceJobs: bay.serviceJobs.slice(0, 1) }, "t", {}).current, null);
eq("next stage", [nextStage("diagnosed", true), nextStage("diagnosed", false), nextStage("in_progress", false), nextStage("delivered", false)], ["awaiting_parts", "in_progress", "done", null]);

console.log("\n-- Sales page --");
const saleOf = (id: string, customerId: string, status: string, date: string, itemId: string, qty: number) => ({
  id, customerId, status, date, dueDate: date, fxRate: 1, discountKind: "percent", discountValue: 0,
  lines: [{ itemId, qty, unitPrice: 10, discountPercent: 0, taxRate: 0 }],
});
const counter = {
  items: [
    { id: "a", active: true, minStock: 0 }, { id: "b", active: true, minStock: 5 },
    { id: "c", active: true, minStock: 0 }, { id: "old", active: false, minStock: 0 },
  ],
  stockMoves: [{ itemId: "a", warehouseId: "w", qtyDelta: 9 }, { itemId: "b", warehouseId: "w", qtyDelta: 4 }],
  purchaseOrders: [
    { status: "ordered", expectedDate: "2026-06-20", lines: [{ itemId: "c", qty: 3 }] },
    { status: "partial", expectedDate: "2026-06-12", lines: [{ itemId: "c", qty: 5, receivedQty: 4 }] },
    { status: "cancelled", expectedDate: "2026-06-01", lines: [{ itemId: "a", qty: 8 }] },
  ],
  customers: [
    { id: "new", active: true }, { id: "quiet", active: true }, { id: "busy", active: true },
    { id: "drafted", active: true }, { id: "gone", active: false },
  ],
  salesInvoices: [
    saleOf("1", "quiet", "issued", "2026-04-01", "a", 1), saleOf("2", "busy", "paid", "2026-06-01", "b", 6),
    saleOf("3", "drafted", "issued", "2026-02-01", "a", 1), saleOf("4", "drafted", "draft", "2026-06-05", "c", 50),
    saleOf("5", "new", "void", "2026-05-01", "c", 50),
  ],
  payments: [{ invoiceId: "3", amount: 10, fxRate: 1, direction: "in" }],
} as unknown as Database;
eq("sellable, best sold first", sellable(counter, "2026-06-10").map((x) => [x.itemId, x.qty, x.health, x.coming]), [
  ["b", 4, "low", null], ["a", 9, "ok", null], ["c", 0, "out", { qty: 4, date: "2026-06-12" }],
]);
eq("drafts", openDrafts(counter, "2026-06-10").map((x) => [x.invoice.id, x.total, x.days]), [["4", 500, 5]]);
eq("quiet customers", quietCustomers(counter, "2026-06-10").map((x) => [x.customer.id, x.last, x.overdue]), [
  ["drafted", "2026-02-01", 0], ["quiet", "2026-04-01", 10], ["new", null, 0],
]);
eq("search spelling", [
  found(fold("كرسي أسنان"), "اسنان كرسى"), found(fold("İğne Kompresör"), "igne KOMPRESOR"), found(fold("DU-001"), "du 9"),
], [true, true, false]);

console.log("\n-- Quotes --");
const offer = (id: string, status: string, validUntil: string) => ({
  id, number: id, status, validUntil, fxRate: 2, discountKind: "percent", discountValue: 0,
  lines: [{ qty: 1, unitPrice: 10, discountPercent: 0, taxRate: 20 }],
});
const offers = { quotes: [offer("a", "sent", "2026-06-20"), offer("b", "sent", "2026-06-09"), offer("c", "draft", "2026-06-10"), offer("d", "accepted", "2026-06-01"), offer("e", "declined", "2026-06-30")] } as unknown as Database;
eq("open quotes, soonest first", openQuotes(offers, "2026-06-10").map((x) => [x.quote.id, x.state, x.daysLeft, x.total]), [
  ["b", "expired", -1, 24], ["c", "draft", 0, 24], ["a", "sent", 10, 24],
]);
eq("the last day still counts", quoteState({ status: "sent", validUntil: "2026-06-10" }, "2026-06-10"), "sent");

console.log("\n-- Reports --");
const year = {
  items: [{ id: "m", cost: 40, itemType: "product" }],
  serviceJobs: [],
  stockMoves: [],
  salesInvoices: [
    { ...saleOf("1", "x", "paid", "2026-01-10", "m", 2), sellerId: "u" },
    { ...saleOf("2", "x", "issued", "2026-03-01", "m", 1), sellerId: null },
    saleOf("3", "x", "draft", "2026-01-11", "m", 9),
    saleOf("4", "x", "paid", "2025-12-31", "m", 9),
  ],
  expenses: [
    { date: "2026-01-31", category: "rent", amount: 100, fxRate: 0.5 },
    { date: "2026-03-05", category: "transport", amount: 7, fxRate: 1 },
  ],
} as unknown as Database;
const pl = profitByMonth(year, 2026);
const plLine = (key: string) => pl.find((r) => r.key === key)!;
const flow = moneyFlow(year, "2026-01-01", "2026-12-31");
eq("profit agrees with the dashboard", plLine("net").total, flow.profit);
eq("goods by month", plLine("goods").months.slice(0, 3), [80, 0, 40]);
eq("expenses by month, in the main currency", plLine("expenses").months.slice(0, 3), [50, 0, 7]);
const sold = salesBy(year, "seller", "2026-01-01", "2026-12-31");
eq("sales by seller, drafts and last year left out", sold.map((r) => [r.id, r.invoices, r.units, r.cost]), [["u", 1, 2, 80], ["", 1, 1, 40]]);
eq("sales tables add up to the profit report", sold.reduce((s, r) => s + r.net, 0), plLine("sales").total);

console.log("\n-- What goods cost --");
const moved = (type: string, refId: string, date: string, itemId: string, qtyDelta: number, unitCost: number) => ({ type, refId, date, itemId, qtyDelta, unitCost });
const costed = {
  ...year,
  // Today's cost of "m" is 40; it was 25 when invoice 1 was sold.
  items: [{ id: "m", cost: 40, itemType: "product" }, { id: "bulb", cost: 9, itemType: "spare_part" }],
  salesInvoices: [
    ...year.salesInvoices,
    // A repair's invoice: its part was fitted already, so the line names no item.
    { ...saleOf("5", "y", "issued", "2026-03-02", "m", 2), sellerId: "u", lines: [{ itemId: null, qty: 2, unitPrice: 10, discountPercent: 0, taxRate: 0 }] },
  ],
  serviceJobs: [{ id: "j", invoiceId: "5" }, { id: "w", invoiceId: null, underWarranty: true }],
  stockMoves: [
    moved("sale", "1", "2026-01-10", "m", -2, 25),
    moved("sale", "2", "2026-03-01", "m", -1, 0),
    moved("service", "j", "2026-02-27", "bulb", -2, 6),
    moved("service", "w", "2026-02-28", "bulb", -1, 6),
    moved("purchase", "o", "2026-02-01", "m", 5, 40),
  ],
} as unknown as Database;
const costedPl = profitByMonth(costed, 2026);
// January at that day's cost; March falls back to today's, none was known then.
eq("goods at the day's cost, fitted parts with them", costedPl.find((r) => r.key === "goods")!.months.slice(0, 3), [50, 18, 40]);
eq("dashboard agrees", moneyFlow(costed, "2026-01-01", "2026-12-31").profit, costedPl.find((r) => r.key === "net")!.total);
const dearer = { ...costed, items: costed.items.map((i) => ({ ...i, cost: i.cost * 2 })) } as Database;
eq("a new price leaves January alone", profitByMonth(dearer, 2026).find((r) => r.key === "goods")!.months[0], 50);
for (const by of ["item", "customer", "seller"] as const) {
  // The free warranty part is in the profit report only.
  eq(`sales by ${by} carry the billed repair's part`, salesBy(costed, by, "2026-01-01", "2026-12-31").reduce((s, r) => s + r.cost, 0), 102);
}
eq("no cost without sight of it", salesBy({ ...costed, stockMoves: [], items: costed.items.map((i) => ({ ...i, cost: 0 })) }, "item", "2026-01-01", "2026-12-31").reduce((s, r) => s + r.cost, 0), 0);
eq("average of shelf and delivery", averageCost({ cost: 500 }, 5, 5, 600), 550);
eq("an empty shelf takes the new price", averageCost({ cost: 500 }, 0, 5, 600), 600);
eq("an item without a cost takes the new price", averageCost({ cost: 0 }, 3, 5, 600), 600);
eq("a delivery without a price changes nothing", averageCost({ cost: 500 }, 5, 5, 0), 500);

eq("model numbers sort by value", ["M200", "M100", "M50"].sort((a, b) => compareNames(a, b, "ar")), ["M50", "M100", "M200"]);

console.log(fails === 0 ? "\nALL PASS" : `\n${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
