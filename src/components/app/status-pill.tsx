"use client";

import type { ServiceStatus } from "@/lib/data/types";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { SERVICE_TONE, serviceKey } from "@/lib/labels";
import type { Tone } from "@/components/ui/primitives";

/** Pill, its dot, and the wash behind a board column of that stage. */
const PILL: Record<Tone, { pill: string; dot: string; column: string }> = {
  neutral: { pill: "bg-press text-ink", dot: "bg-faint", column: "bg-sunken/60" },
  muted: { pill: "bg-press text-muted", dot: "bg-faint", column: "bg-sunken/60" },
  accent: { pill: "bg-info-soft text-info", dot: "bg-info", column: "bg-info-soft/25" },
  warn: { pill: "bg-warn-soft text-warn", dot: "bg-warn", column: "bg-warn-soft/25" },
  progress: { pill: "bg-progress-soft text-progress", dot: "bg-progress", column: "bg-progress-soft/25" },
  success: { pill: "bg-success-soft text-success", dot: "bg-success", column: "bg-success-soft/25" },
  danger: { pill: "bg-danger-soft text-danger", dot: "bg-danger", column: "bg-danger-soft/25" },
};

export const columnTint = (status: ServiceStatus) => PILL[SERVICE_TONE[status]].column;

export const stageFill = (status: ServiceStatus) => PILL[SERVICE_TONE[status]].dot;

/** A repair's stage. A pill with a dot, so it reads as a stage and not as a tag. */
export function StatusPill({ status }: { status: ServiceStatus }) {
  const t = useT();
  const look = PILL[SERVICE_TONE[status]];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 h-6 ps-2 pe-2.5 rounded-full text-2xs font-medium whitespace-nowrap",
        look.pill,
      )}
    >
      <span className={cn("size-2 rounded-full shrink-0", look.dot)} />
      {t(serviceKey(status))}
    </span>
  );
}

export function StatusDot({ status }: { status: ServiceStatus }) {
  return <span aria-hidden="true" className={cn("size-2.5 rounded-full shrink-0", PILL[SERVICE_TONE[status]].dot)} />;
}
