"use client";

/**
 * The technician's page, made for a phone in one hand. The stage rail is ported
 * from Dashboardblocks (dashboardblocks.com) checklist-02, the lists from
 * schedule-03.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */

import Link from "next/link";
import { useState, useTransition } from "react";
import { setJobStatus } from "@/app/actions/service";
import type { ServiceStatus } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { serviceKey } from "@/lib/labels";
import { countedPhrase } from "@/lib/plural";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/page";
import { Badge, Button, LinkButton, Num } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { IconPhone } from "@/components/ui/icons";
import { AllGood, Panel } from "./manager-dashboard";
import { StatusPill } from "./status-pill";

export interface CurrentJob {
  id: string;
  name: string;
  fault: string;
  customer: string;
  phone: string;
  status: ServiceStatus;
  next: ServiceStatus | null;
  parts: { name: string; qty: number; state: "used" | "ready" | "short" }[];
}

const RAIL: ServiceStatus[] = ["received", "diagnosed", "awaiting_parts", "in_progress", "done"];
const PART_TONE = { used: "neutral", ready: "success", short: "danger" } as const;

export function CurrentPanel({ job, waiting }: { job: CurrentJob | null; waiting: boolean }) {
  const { t } = useLocale();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  /** The last move, kept after the next repair takes this place, so it can be taken back. */
  const [moved, setMoved] = useState<{ id: string; name: string; from: ServiceStatus; to: ServiceStatus } | null>(null);

  function move(id: string, to: ServiceStatus, after: typeof moved) {
    startTransition(async () => {
      const result = await setJobStatus(id, to);
      if (result.ok) setMoved(after);
      else toast(t(result.errorKey as MessageKey), "danger");
    });
  }

  const step = job ? RAIL.indexOf(job.status) : -1;
  const untaken = job?.status === "in_progress" && job.parts.some((p) => p.state !== "used");

  return (
    <div className="grid gap-3">
      <div role="status" className="contents">
        {moved && (
          <p className="anim-rise flex items-center justify-between gap-3 min-h-11 ps-4 pe-1 rounded-lg bg-success-soft text-xs">
            <span className="min-w-0 py-2">{t("tech.moved", { name: moved.name, stage: t(serviceKey(moved.to)) })}</span>
            <Button variant="ghost" disabled={pending} onClick={() => move(moved.id, moved.from, null)} className="shrink-0">
              {t("tech.undo")}
            </Button>
          </p>
        )}
      </div>

      {!job ? (
        <section className="border border-line rounded-lg shadow-card p-4 lg:p-5">
          <EmptyState
            compact
            title={t(waiting ? "tech.allBlocked" : "tech.nothing")}
            hint={t(waiting ? "tech.allBlockedHint" : "tech.nothingHint")}
          />
        </section>
      ) : (
        <section
          aria-label={t(job.status === "in_progress" ? "tech.inHand" : "tech.startWith")}
          className="border border-line rounded-lg shadow-card p-4 lg:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-2xs text-muted">{t(job.status === "in_progress" ? "tech.inHand" : "tech.startWith")}</p>
            <StatusPill status={job.status} />
          </div>
          <h2 className="mt-2 text-xl lg:text-2xl font-semibold leading-snug">
            <bdi>{job.name}</bdi>
          </h2>
          {job.fault && (
            <p className="text-sm mt-0.5">
              <bdi>{job.fault}</bdi>
            </p>
          )}
          <p className="text-xs text-muted mt-1">
            <bdi>{job.customer}</bdi>
          </p>

          <ol aria-label={t("tech.stage", { n: step + 1, m: RAIL.length })} className="grid grid-cols-5 gap-1.5 mt-5">
            {RAIL.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} className="min-w-0">
                <span className={cn("block h-1.5 rounded-full", i <= step ? "bg-accent" : "bg-press")} />
                <span
                  className={cn(
                    "max-sm:sr-only block text-2xs mt-1.5",
                    i === step ? "font-semibold" : i < step ? "text-muted" : "text-faint",
                  )}
                >
                  {t(serviceKey(s))}
                </span>
              </li>
            ))}
          </ol>
          <p aria-hidden="true" className="sm:hidden text-2xs text-muted mt-2">
            {t("tech.stage", { n: step + 1, m: RAIL.length })}
          </p>

          {job.parts.length > 0 && (
            <ul className="mt-4 hairline-t">
              {job.parts.map((p, i) => (
                <li key={i} className="flex items-center gap-3 min-h-12 py-2 hairline-b text-xs">
                  <span className="flex-1 min-w-0">
                    <bdi>{p.name}</bdi> <Num className="text-muted">×{p.qty}</Num>
                  </span>
                  <Badge tone={PART_TONE[p.state]}>{t(`tech.part.${p.state}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
          {untaken && <p className="text-2xs text-warn mt-3">{t("tech.takeParts")}</p>}

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mt-5">
            {job.next && (
              <Button
                variant="primary"
                disabled={pending}
                onClick={() => move(job.id, job.next!, { id: job.id, name: job.name, from: job.status, to: job.next! })}
                className="col-span-2 max-sm:h-13 max-sm:text-sm"
              >
                {t("tech.moveTo", { stage: t(serviceKey(job.next)) })}
              </Button>
            )}
            {job.phone && (
              <LinkButton
                href={`tel:${job.phone.replace(/[^+\d]/g, "")}`}
                aria-label={t("tech.callName", { name: job.customer })}
                className="max-sm:h-12"
              >
                <IconPhone size={18} />
                {t("tech.call")}
              </LinkButton>
            )}
            <LinkButton href={`/service/${job.id}`} className={cn("max-sm:h-12", !job.phone && "max-sm:col-span-2")}>
              {t("tech.openCard")}
            </LinkButton>
          </div>
        </section>
      )}
    </div>
  );
}

export interface NextJob {
  id: string;
  name: string;
  customer: string;
  status: ServiceStatus;
  days: number;
  blocked: boolean;
  mine: boolean;
}

export function NextPanel({ jobs }: { jobs: NextJob[] }) {
  const { t, locale } = useLocale();
  return (
    <Panel title={t("tech.next")} hint={t("tech.nextHint")}>
      {jobs.length === 0 ? (
        <AllGood title={t("tech.nextNone")} />
      ) : (
        <ul className="-mb-2">
          {jobs.map((j) => (
            <li key={j.id} className="hairline-b last:border-b-0">
              <Link
                href={`/service/${j.id}`}
                className="flex items-center gap-3 min-h-16 py-3 hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-sm lg:text-xs font-medium">
                    <bdi>{j.name}</bdi>
                  </span>
                  <span className="block text-2xs text-muted">
                    <bdi>{j.customer}</bdi>
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end gap-1">
                  <StatusPill status={j.status} />
                  <span className="text-2xs text-muted">
                    {!j.mine ? (
                      <span className="font-semibold text-ink">{t("mgr.unassigned")}</span>
                    ) : j.blocked && j.status !== "awaiting_parts" ? (
                      <span className="font-semibold text-warn">{t("tech.waitsPart")}</span>
                    ) : j.days <= 0 ? (
                      t("service.today")
                    ) : (
                      t("service.daysOpen", { d: countedPhrase(locale, "day", j.days) })
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export interface PartRow {
  name: string;
  qty: number;
  /** Days until it arrives; negative when late, null when not ordered. */
  inDays: number | null;
  /** The repair that waits for it. */
  job?: { id: string; name: string };
}

export function PartsPanel({ parts }: { parts: PartRow[] }) {
  const { t, locale } = useLocale();
  const days = (n: number) => countedPhrase(locale, "day", n);
  return (
    <Panel title={t("tech.parts")} hint={t("tech.partsHint")}>
      {parts.length === 0 ? (
        <EmptyState compact title={t("tech.partsNone")} />
      ) : (
        <ul className="-mb-2">
          {parts.map((p, i) => (
            <li key={i} className="flex items-center gap-3 min-h-16 py-2.5 hairline-b last:border-b-0">
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-medium">
                  <bdi>{p.name}</bdi> <Num className="font-normal text-muted">×{p.qty}</Num>
                </span>
                {p.job && (
                  <Link
                    href={`/service/${p.job.id}`}
                    className="flex items-center min-h-11 lg:min-h-0 -my-2 lg:my-0 text-2xs text-accent hover:underline"
                  >
                    {t("tech.for", { name: p.job.name })}
                  </Link>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 text-2xs text-end",
                  p.inDays === null || p.inDays < 0
                    ? "font-semibold text-danger"
                    : p.inDays === 0
                      ? "font-semibold text-success"
                      : "text-muted",
                )}
              >
                {p.inDays === null
                  ? t("tech.notOrdered")
                  : p.inDays === 0
                    ? t("tech.arrivesToday")
                    : p.inDays < 0
                      ? t("tech.arrivesLate", { d: days(-p.inDays) })
                      : t("tech.arrivesIn", { d: days(p.inDays) })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** What this person spent for the company this month. */
export function SpendingPanel({
  today,
  month,
  rows,
}: {
  today: string;
  month: string;
  rows: { id: string; name: string; date: string; amount: string }[];
}) {
  const { t } = useLocale();
  return (
    <Panel title={t("tech.spent")} hint={t("tech.spentHint")}>
      <dl className="flex gap-8">
        {[
          { label: t("tech.spentToday"), value: today },
          { label: t("tech.spentMonth"), value: month },
        ].map((f) => (
          <div key={f.label}>
            <dt className="text-2xs text-muted">{f.label}</dt>
            <dd className="text-lg font-medium">
              <Num>{f.value}</Num>
            </dd>
          </div>
        ))}
      </dl>
      {rows.length > 0 && (
        <ul className="mt-3 -mb-2 hairline-t">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 min-h-12 py-2 hairline-b last:border-b-0 text-xs">
              <span className="flex-1 min-w-0">
                <span className="block truncate">
                  <bdi>{r.name}</bdi>
                </span>
                <Num className="text-2xs text-muted">{r.date}</Num>
              </span>
              <Num className="font-medium">{r.amount}</Num>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
