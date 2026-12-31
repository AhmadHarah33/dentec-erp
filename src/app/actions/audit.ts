"use server";

import { guard } from "@/lib/auth/server";
import { COLLECTION_AREA, listAudit } from "@/lib/audit";
import { tell, type AuditLine } from "@/lib/audit-words";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { fail, ok, type Result } from "./shared";

/**
 * The change history of one record, for the "History" card on its page.
 * Readable by whoever may edit the area the record belongs to: the log holds
 * old and new values, which can include prices and costs.
 */
export async function recordHistory(collection: string, recordId: string): Promise<Result<AuditLine[]>> {
  const area = COLLECTION_AREA[collection];
  if (!area) return fail("msg.error", "unknown-collection");
  const gate = await guard(area, "edit");
  if (!gate.ok) return gate;
  const [rows, db, { t, locale }] = await Promise.all([
    listAudit({ collection, recordId, limit: 100 }),
    snapshot(),
    getI18n(),
  ]);
  return ok(rows.map((r) => tell(r, db, locale, t)));
}
