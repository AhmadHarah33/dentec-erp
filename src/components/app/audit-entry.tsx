"use client";

import Link from "next/link";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatDateTime } from "@/lib/dates";
import { Badge, Num } from "@/components/ui/primitives";
import type { AuditLine } from "@/lib/audit-words";

const ACTION_TONE = { insert: "success", update: "accent", delete: "danger" } as const;

/** One line of the log: who did what to which record, when, and for a change the old value and the new. */
export function AuditEntry({
  entry,
  showRecord,
}: {
  entry: AuditLine;
  /** Say which record it was (the activity page); a record's own history leaves it out. */
  showRecord?: boolean;
}) {
  const { t, locale } = useLocale();
  const name = (
    <>
      {entry.kind} {entry.title && <bdi className="font-semibold">{entry.title}</bdi>}
    </>
  );
  return (
    <li className="py-3 hairline-b last:border-b-0 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge tone={ACTION_TONE[entry.action]}>{t(`audit.${entry.action}` as MessageKey)}</Badge>
        {showRecord &&
          (entry.href ? (
            <Link href={entry.href} className="hover:text-accent max-md:min-h-11 inline-flex items-center gap-1">
              {name}
            </Link>
          ) : (
            <span>{name}</span>
          ))}
        <span className="text-muted">
          <bdi>{entry.who}</bdi>
        </span>
        <Num className="text-2xs text-muted ms-auto">{formatDateTime(entry.at, locale)}</Num>
      </div>
      {entry.changes.length > 0 && (
        <ul className="mt-2 grid gap-1 text-2xs text-muted">
          {entry.changes.map((c) => (
            <li key={c.field}>
              <span className="text-ink">{c.field}</span>
              {c.to && (
                <>
                  {": "}
                  {t("audit.fromTo", { from: `\u2068${c.from}\u2069`, to: `\u2068${c.to}\u2069` })}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
