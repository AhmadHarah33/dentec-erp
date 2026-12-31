import type { CurrencyCode, Customer, Database, ID, Item, JobCardTemplate, MachineUnit, Role, ServiceJob, User, Warehouse } from "./data/types";
import { resolveTemplate } from "./job-template";
import { opensDocument, withoutCost } from "./permissions";
import { jobShortages, type Shortage } from "./service";
import { buildStockIndex, onHand } from "./stock";

export type DocRef = { id: string; number: string };

/** Everything a job's card needs to show itself and offer choices. */
export interface JobContext {
  customers: Customer[];
  /** Without cost for roles that may not see it. */
  items: Item[];
  users: User[];
  units: MachineUnit[];
  warehouses: Warehouse[];
  currency: CurrencyCode;
  /** The card as the owner arranged it. */
  template: JobCardTemplate;
  /** Item id → on hand across all warehouses. */
  onHand: Record<string, number>;
  /** Job id → parts it cannot get. Jobs in the clear are omitted. */
  shortages: Record<string, Shortage[]>;
  /** Invoice id → number, for those the reader may open among the ones these jobs and machines refer to. */
  invoices: Record<string, DocRef>;
}

/** Server-side: gathers the context once for however many jobs a page shows. */
export function jobContext(db: Database, who: { id: ID; role: Role }, jobs: ServiceJob[]): JobContext {
  const index = buildStockIndex(db.stockMoves);
  const shortages: Record<string, Shortage[]> = {};
  for (const job of jobs) {
    const short = jobShortages(job, index);
    if (short.length > 0) shortages[job.id] = short;
  }
  const wanted = new Set([...jobs.map((j) => j.invoiceId), ...db.units.map((u) => u.invoiceId)]);
  return {
    customers: db.customers,
    items: withoutCost(db.items, who.role),
    users: db.users,
    units: db.units,
    warehouses: db.warehouses,
    currency: db.settings.baseCurrency,
    template: resolveTemplate(db.settings.jobCard),
    onHand: Object.fromEntries(db.items.map((i) => [i.id, onHand(index, i.id)])),
    shortages,
    invoices: Object.fromEntries(
      db.salesInvoices
        .filter((i) => wanted.has(i.id) && opensDocument(who, i))
        .map((i) => [i.id, { id: i.id, number: i.number }]),
    ),
  };
}
