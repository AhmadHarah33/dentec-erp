import { cn } from "@/lib/cn";

/** One row of the sidebar: an icon that never moves, then its name. */
export const ROW =
  "flex items-center gap-2.5 px-[13px] rounded-sm text-xs font-medium text-start transition-colors duration-[var(--dur-swift)]";

/**
 * A name beside an icon. Folding, it is gone before the closing edge reaches
 * it; opening, it waits until there is room. Still read out when faded.
 */
export function RailLabel({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "min-w-0 whitespace-nowrap overflow-hidden transition-opacity duration-200 delay-100 ease-out",
        "group-data-[folded]/rail:opacity-0 group-data-[folded]/rail:duration-100 group-data-[folded]/rail:delay-0",
        className,
      )}
    >
      {children}
    </span>
  );
}
