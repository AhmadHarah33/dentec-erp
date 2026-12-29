import type { MessageKey } from "./i18n";
import type { JobCardTemplate, JobField, JobFieldType, ServiceJob, ServiceStatus } from "./data/types";
import { SERVICE_STATUSES, serviceKey } from "./labels";

/**
 * What a repair card asks for. The owner edits this list: rename, reorder,
 * hide, choose what shows on the board, and add fields of their own.
 */
export interface BuiltInField {
  id: string;
  labelKey: MessageKey;
  /** A block of its own under the details, not a line in them. */
  section?: boolean;
  /** The app cannot work without it, so it cannot be hidden. */
  locked?: boolean;
  /** Whether it can show on the board's cards, and whether it does by default. */
  onCard?: boolean;
}

export const BUILT_IN: BuiltInField[] = [
  { id: "status", labelKey: "label.status", locked: true },
  { id: "customer", labelKey: "label.customer", locked: true, onCard: true },
  { id: "technician", labelKey: "label.technician", onCard: true },
  { id: "machine", labelKey: "label.machine", onCard: true },
  { id: "serial", labelKey: "label.serialNo", onCard: false },
  { id: "date", labelKey: "label.date", onCard: true },
  { id: "warranty", labelKey: "label.warranty", onCard: true },
  { id: "labor", labelKey: "label.laborCharge", onCard: false },
  { id: "diagnosis", labelKey: "label.diagnosis", section: true },
  { id: "parts", labelKey: "label.parts", section: true },
  { id: "notes", labelKey: "label.notes", section: true },
];

export const builtIn = (id: string) => BUILT_IN.find((b) => b.id === id);

export const FIELD_TYPES: JobFieldType[] = ["text", "number", "date", "choice", "yesno"];

/** Ids of the owner's own fields; everything else in a template is built in. */
export const CUSTOM_ID = /^x_[a-z0-9]{4,20}$/;

/**
 * A saved template made whole: unknown entries dropped, and any built-in field
 * it does not mention added in its usual order, so a field introduced by an
 * update appears instead of vanishing.
 */
export function resolveTemplate(saved?: JobCardTemplate): JobCardTemplate {
  const fields: JobField[] = (saved?.fields ?? []).filter((f) => builtIn(f.id) || (CUSTOM_ID.test(f.id) && f.type));
  for (const b of BUILT_IN) {
    if (!fields.some((f) => f.id === b.id)) fields.push({ id: b.id, onCard: b.onCard });
  }
  return { ...saved, fields };
}

export const isSection = (f: JobField) => builtIn(f.id)?.section === true;

/** The owner's names for the stages, as dictionary overrides. */
export function stageNames(template?: JobCardTemplate): Partial<Record<MessageKey, string>> {
  const out: Partial<Record<MessageKey, string>> = {};
  for (const s of SERVICE_STATUSES) {
    const name = template?.stages?.[s as ServiceStatus]?.trim();
    if (name) out[serviceKey(s)] = name;
  }
  return out;
}

export type JobChange = Omit<Partial<ServiceJob>, "custom"> & {
  /** Only the custom fields that changed; null clears one. */
  custom?: Record<string, string | number | boolean | null>;
};

/** Merges custom values one by one, so saving one never writes back the others. */
export function mergeCustom(
  current: ServiceJob["custom"],
  change: JobChange["custom"],
): Record<string, string | number | boolean> {
  const merged = { ...current, ...change };
  return Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== null && v !== "")) as Record<
    string,
    string | number | boolean
  >;
}

export function applyChange(job: ServiceJob, { custom, ...change }: JobChange): ServiceJob {
  return { ...job, ...change, ...(custom ? { custom: mergeCustom(job.custom, custom) } : {}) };
}
