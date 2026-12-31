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
 * A phone reads them as lines: name on one side, number on the other.
 * After the "Plain Row" stat group of Dashboardblocks.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="flex flex-col gap-y-1.5 md:flex-row md:flex-wrap md:gap-x-8 md:gap-y-4 mb-5">
      {items.map((f, i) => (
        <div key={f.label} className={cn("min-w-0 max-md:flex max-md:flex-wrap max-md:items-baseline max-md:justify-between max-md:gap-x-3", i > 0 && "md:border-s md:border-line md:ps-8")}>
          <dt className="text-xs md:text-2xs text-muted">{f.label}</dt>
          <dd
            className={cn(
              "text-base md:text-xl lg:text-2xl font-semibold md:font-medium leading-tight md:mt-1",
              f.tone === "good" && "text-success",
              f.tone === "bad" && "text-danger",
            )}
          >
            <Num>{f.value}</Num>
          </dd>
          {f.note && <dd className="text-2xs text-muted md:mt-0.5 max-md:w-full">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
