"use client";

import Link from "next/link";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/dates";
import { Num } from "@/components/ui/primitives";
import type { AuditLine } from "@/lib/audit-words";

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
  const action = t(`audit.${entry.action}` as MessageKey);
  const name = (
    <>
      {entry.kind} {entry.title && <bdi className="font-medium">{entry.title}</bdi>}
    </>
  );
  return (
    <li className="relative py-2 hairline-b last:border-b-0 text-xs md:py-2.5">
      <div className="md:flex md:items-center md:gap-4">
        <div className="flex items-baseline gap-3 min-w-0 flex-1">
          <span className="min-w-0 flex-1 truncate">
            {!showRecord ? (
              action
            ) : entry.href ? (
              // The link covers the line above the changes, so a finger has the whole row.
              <Link href={entry.href} className="hover:text-accent after:absolute after:inset-x-0 after:top-0 after:h-12">
                {name}
              </Link>
            ) : (
              name
            )}
          </span>
          {showRecord && (
            <span className={cn("shrink-0 text-2xs", entry.action === "delete" ? "text-danger" : "text-muted")}>{action}</span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-3 text-2xs text-muted md:w-64 md:shrink-0">
          <bdi className="truncate">{entry.who}</bdi>
          <Num className="shrink-0">{formatDateTime(entry.at, locale)}</Num>
        </div>
      </div>
      {entry.changes.length > 0 && (
        <ul className="mt-1 grid gap-0.5 text-2xs text-muted">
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
