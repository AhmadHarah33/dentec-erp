"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import type { AuditLine } from "@/lib/audit-words";
import { EmptyState } from "@/components/ui/page";
import { Button, Select } from "@/components/ui/primitives";
import { SettingsSection } from "@/components/app/settings-nav";
import { AuditEntry } from "@/components/app/audit-entry";

export function ActivityClient({
  rows,
  collections,
  collection,
  olderCursor,
  firstPage,
}: {
  rows: AuditLine[];
  collections: string[];
  collection: string;
  olderCursor: number | null;
  firstPage: boolean;
}) {
  const t = useT();
  const router = useRouter();

  const href = (params: { collection?: string; before?: number | null }) => {
    const q = new URLSearchParams();
    if (params.collection) q.set("collection", params.collection);
    if (params.before) q.set("before", String(params.before));
    const s = q.toString();
    return "/settings/activity" + (s ? `?${s}` : "");
  };

  return (
    <SettingsSection
      title={t("nav.activity")}
      hint={t("audit.subtitle")}
      action={
        <Select
          className="w-auto min-w-36"
          aria-label={t("audit.filter")}
          value={collection}
          onChange={(e) => router.push(href({ collection: e.target.value }))}
        >
          <option value="">{t("audit.allRecords")}</option>
          {collections.map((c) => (
            <option key={c} value={c}>
              {t(`audit.c.${c}` as MessageKey)}
            </option>
          ))}
        </Select>
      }
    >
        {rows.length === 0 ? (
          <EmptyState title={t("audit.empty")} hint={t("audit.emptyHint")} />
        ) : (
          <ul>
            {rows.map((r) => (
              <AuditEntry key={r.id} entry={r} showRecord />
            ))}
          </ul>
        )}

      <div className="flex items-center justify-between gap-2 mt-4">
        {!firstPage ? (
          <Button onClick={() => router.push(href({ collection }))}>{t("audit.newest")}</Button>
        ) : (
          <span />
        )}
        {olderCursor !== null && (
          <Button onClick={() => router.push(href({ collection, before: olderCursor }))}>{t("audit.older")}</Button>
        )}
      </div>
    </SettingsSection>
  );
}
