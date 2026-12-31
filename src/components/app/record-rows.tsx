import Link from "next/link";
import type { ReactNode } from "react";
import { Num } from "@/components/ui/primitives";

export interface RecordRow {
  id: string;
  href: string;
  number: string;
  date: string;
  /** What it is about, when the number does not say it. */
  note?: string;
  badge: ReactNode;
  value?: string;
}

/** The documents on a customer's or a supplier's page: one line each, two on a phone. The whole row opens it. */
export function RecordRows({ rows }: { rows: RecordRow[] }) {
  return (
    <ul className="pb-1">
      {rows.map((r) => (
        <li key={r.id} className="hairline-b last:border-b-0">
          <Link
            href={r.href}
            className="flex items-center gap-3 min-h-14 sm:min-h-11 px-4 py-1.5 text-xs hover:bg-sunken transition-colors"
          >
            <span className="flex-1 min-w-0 sm:flex sm:items-center sm:gap-4">
              <span className="block shrink-0 sm:w-28 font-medium">
                <Num>{r.number}</Num>
              </span>
              <span className="flex gap-x-3 min-w-0 text-2xs text-muted sm:flex-1">
                <span className="shrink-0 sm:w-20">
                  <Num>{r.date}</Num>
                </span>
                {r.note && (
                  <span className="truncate">
                    <bdi>{r.note}</bdi>
                  </span>
                )}
              </span>
            </span>
            <span className="shrink-0 flex flex-col items-end gap-0.5 sm:flex-row-reverse sm:items-center sm:gap-4">
              {r.value && (
                <span className="font-medium sm:w-28 sm:text-end">
                  <Num>{r.value}</Num>
                </span>
              )}
              {r.badge}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
