import type { ReactNode } from "react";
import { Num } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

export interface Figure {
  label: string;
  value: string;
  tone?: "good" | "bad";
  note?: ReactNode;
}

/**
 * The few totals a money page opens with, in one quiet row split by hairlines.
 * After the "Plain Row" stat group of Dashboardblocks.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 md:flex md:flex-wrap gap-x-8 gap-y-4 mb-6">
      {items.map((f, i) => (
        <div key={f.label} className={cn("min-w-0", i > 0 && "md:border-s md:border-line md:ps-8")}>
          <dt className="text-2xs text-muted">{f.label}</dt>
          <dd
            className={cn(
              "text-xl lg:text-2xl font-medium leading-tight mt-1",
              f.tone === "good" && "text-success",
              f.tone === "bad" && "text-danger",
            )}
          >
            <Num>{f.value}</Num>
          </dd>
          {f.note && <dd className="text-2xs text-muted mt-0.5">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
