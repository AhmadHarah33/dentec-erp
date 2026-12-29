"use client";

import { useCallback, useOptimistic, useState, useTransition, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ServiceJob, ServicePart, ServiceStatus } from "@/lib/data/types";
import type { JobContext } from "@/lib/service-context";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/context";
import { localName, SERVICE_STATUSES, serviceKey } from "@/lib/labels";
import { formatMoney, formatNumber } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { warrantyState } from "@/lib/warranty";
import { jobIsBillable } from "@/lib/service";
import { consumeParts, updateJob } from "@/app/actions/service";
import { invoiceJob, orderShortage } from "@/app/actions/service-workflow";
import { useCan } from "@/components/app/member-context";
import { StatusPill } from "@/components/app/status-pill";
import { Avatar, Badge, Button, Num } from "@/components/ui/primitives";
import { DateInput } from "@/components/ui/date-input";
import { InlineNumber, InlineText } from "@/components/ui/inline-edit";
import { Picker, type PickerOption } from "@/components/ui/picker";
import { Confirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  IconAlert,
  IconCalendar,
  IconCart,
  IconClinic,
  IconClose,
  IconCoins,
  IconDocument,
  IconHash,
  IconLoader,
  IconPlus,
  IconShieldCheck,
  IconUser,
  IconWrench,
} from "@/components/ui/icons";

export type JobPatch = Partial<
  Pick<
    ServiceJob,
    | "date"
    | "customerId"
    | "machineItemId"
    | "machineLabel"
    | "serialNo"
    | "reportedFault"
    | "diagnosis"
    | "status"
    | "technicianId"
    | "laborCharge"
    | "underWarranty"
    | "notes"
    | "unitId"
    | "parts"
  >
>;

/**
 * Jobs that change on screen the moment you change them, and catch up with the
 * server behind the scenes. A refused change goes back to what it was and says
 * so.
 */
export function useJobs(jobs: ServiceJob[]) {
  const { t } = useLocale();
  const toast = useToast();
  const [saving, startTransition] = useTransition();
  const [view, apply] = useOptimistic(jobs, (state: ServiceJob[], change: { id: string; patch: JobPatch }) =>
    state.map((j) => (j.id === change.id ? { ...j, ...change.patch } : j)),
  );
  const save = useCallback(
    (id: string, patch: JobPatch) =>
      startTransition(async () => {
        apply({ id, patch });
        const result = await updateJob(id, patch);
        if (!result.ok) toast(t(result.errorKey as MessageKey), "danger");
      }),
    [apply, t, toast],
  );
  return { view, save, saving };
}

const VALUE =
  "flex items-center gap-2 min-w-0 max-w-full w-fit px-2 min-h-11 md:min-h-9 rounded-sm text-xs text-start";
const EDITABLE = cn(VALUE, "hover:bg-sunken data-[state=open]:bg-sunken transition-colors cursor-pointer");

/**
 * A repair card, opened. Every value is edited where it is read and saves
 * itself. The same component is the side panel on the board, the full page,
 * and a new card before it exists.
 */
export function JobDetails({
  job,
  context,
  onPatch,
  draft = false,
}: {
  job: ServiceJob;
  context: JobContext;
  onPatch: (patch: JobPatch) => void;
  /** Not created yet: hides what only a saved job can do. */
  draft?: boolean;
}) {
  const { t, locale } = useLocale();
  const canEdit = useCan("service", "edit");
  const canInvoice = useCan("invoices", "limited");
  const canOrder = useCan("purchasing", "edit");
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmParts, setConfirmParts] = useState(false);

  const { customers, items, users, units, warehouses, currency, onHand, invoices } = context;
  const money = (n: number) => formatMoney(n, currency, locale);
  const customer = customers.find((c) => c.id === job.customerId);
  const technician = users.find((u) => u.id === job.technicianId);
  const unit = job.unitId ? units.find((u) => u.id === job.unitId) : undefined;
  const machine = items.find((i) => i.id === job.machineItemId);
  const machineName = machine ? localName(machine, locale) : job.machineLabel;
  const invoice = job.invoiceId ? invoices[job.invoiceId] : undefined;
  const unitInvoice = unit?.invoiceId ? invoices[unit.invoiceId] : undefined;
  const shortages = draft ? [] : (context.shortages[job.id] ?? []);
  const itemLabel = (id: string) => localName(items.find((i) => i.id === id), locale);

  const partsTotal = job.parts.reduce((sum, p) => sum + p.qty * p.unitPrice, 0);
  const unconsumed = job.parts.some((p) => !p.consumed);
  // Same rule the invoicing action applies, so the button cannot offer an
  // invoice the server would then refuse to raise.
  const billable = !draft && !job.invoiceId && canInvoice && jobIsBillable(job, items);

  const empty = <span className="text-faint">{t("job.empty")}</span>;

  /** Runs an action, says why if it is refused. */
  function run<T>(action: () => Promise<{ ok: true; data: T } | { ok: false; errorKey: string }>, done?: (data: T) => void) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) done?.(result.data);
      else toast(t(result.errorKey as MessageKey), "danger");
    });
  }

  function pickMachine(value: string) {
    const [kind, id] = value.split(":");
    if (kind === "unit") {
      const picked = units.find((u) => u.id === id);
      if (!picked) return;
      onPatch({
        unitId: picked.id,
        machineItemId: picked.itemId,
        machineLabel: itemLabel(picked.itemId),
        serialNo: picked.serialNo,
        // Suggested from the warranty end; the person can still change it.
        underWarranty: warrantyState(picked, job.date) === "active",
      });
    } else {
      onPatch({ unitId: null, machineItemId: id || null, machineLabel: id ? itemLabel(id) : "" });
    }
  }

  const machineOptions: PickerOption[] = [
    ...units
      .filter((u) => job.customerId && u.customerId === job.customerId)
      .map((u) => ({
        value: `unit:${u.id}`,
        label: `${itemLabel(u.itemId)} ${u.serialNo}`,
        node: <bdi>{itemLabel(u.itemId)}</bdi>,
        hint: <Num>{u.serialNo}</Num>,
        group: t("serial.machines"),
      })),
    ...items
      .filter((i) => i.itemType === "product")
      .map((i) => ({ value: `item:${i.id}`, label: localName(i, locale), group: t("job.allMachines") })),
  ];

  function patchPart(id: string, patch: Partial<ServicePart>) {
    onPatch({ parts: job.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }
  function addPart(itemId: string) {
    const item = items.find((i) => i.id === itemId);
    const warehouse = warehouses.find((w) => w.isDefault) ?? warehouses[0];
    if (!item || !warehouse) return;
    const id = `part-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    onPatch({
      parts: [
        ...job.parts,
        { id, itemId, qty: 1, unitPrice: item.price, warehouseId: warehouse.id, consumed: false },
      ],
    });
  }

  return (
    <div>
      <InlineText
        key={`title-${job.id}`}
        value={job.reportedFault}
        onSave={(reportedFault) => onPatch({ reportedFault })}
        label={t("label.fault")}
        placeholder={t("job.title")}
        required={!draft}
        disabled={!canEdit}
        autoFocus={draft}
        live={draft}
        className="text-2xl font-bold leading-snug mb-3"
      />

      {shortages.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-warn-soft px-3 py-2 mb-3 text-2xs text-warn">
          <IconAlert size={16} className="shrink-0" />
          <p className="flex-1 min-w-40">
            <span className="font-semibold">{t("service.shortageTitle")}: </span>
            {shortages.map((s, i) => (
              <span key={s.itemId}>
                {i > 0 && (locale === "ar" ? "، " : ", ")}
                <bdi>{itemLabel(s.itemId)}</bdi> (<Num>{formatNumber(s.short, locale, 0)}</Num>)
              </span>
            ))}
          </p>
          {canOrder && (
            <Button
              size="sm"
              disabled={pending}
              onClick={() =>
                run(
                  () => orderShortage(job.id),
                  (ids) => router.push(ids.length === 1 ? `/purchases/${ids[0]}` : "/purchases"),
                )
              }
            >
              {t("service.orderShortage")}
            </Button>
          )}
        </div>
      )}

      <dl className="flex flex-col gap-0.5">
        <Property icon={IconLoader} label={t("label.status")}>
          <Picker
            label={t("label.status")}
            value={job.status}
            onChange={(status) => onPatch({ status: status as ServiceStatus })}
            disabled={!canEdit}
            className={canEdit ? EDITABLE : VALUE}
            options={SERVICE_STATUSES.filter((s) => !draft || s !== "delivered").map((s) => ({
              value: s,
              label: t(serviceKey(s)),
              node: <StatusPill status={s} />,
            }))}
          >
            <StatusPill status={job.status} />
          </Picker>
        </Property>

        <Property icon={IconClinic} label={t("label.customer")}>
          <Picker
            label={t("label.customer")}
            value={job.customerId}
            onChange={(customerId) =>
              customerId &&
              onPatch({
                customerId,
                // Another customer's machine cannot follow the job.
                ...(unit && unit.customerId !== customerId ? { unitId: null } : {}),
              })
            }
            disabled={!canEdit}
            className={canEdit ? EDITABLE : VALUE}
            options={customers.map((c) => ({ value: c.id, label: c.name }))}
          >
            {customer ? <bdi className="truncate">{customer.name}</bdi> : empty}
          </Picker>
        </Property>

        <Property icon={IconUser} label={t("label.technician")}>
          <Picker
            label={t("label.technician")}
            value={job.technicianId}
            onChange={(id) => onPatch({ technicianId: id || null })}
            disabled={!canEdit}
            clearLabel={t("job.empty")}
            className={canEdit ? EDITABLE : VALUE}
            options={users
              .filter((u) => u.active || u.id === job.technicianId)
              .map((u) => ({
                value: u.id,
                label: u.name,
                node: (
                  <span className="flex items-center gap-2">
                    <Avatar person name={u.name} />
                    <bdi className="truncate">{u.name}</bdi>
                  </span>
                ),
              }))}
          >
            {technician ? (
              <>
                <Avatar person name={technician.name} />
                <bdi className="truncate">{technician.name}</bdi>
              </>
            ) : (
              empty
            )}
          </Picker>
        </Property>

        <Property icon={IconWrench} label={t("label.machine")}>
          <Picker
            label={t("label.machine")}
            value={job.unitId ? `unit:${job.unitId}` : job.machineItemId ? `item:${job.machineItemId}` : ""}
            onChange={pickMachine}
            disabled={!canEdit}
            clearLabel={t("job.empty")}
            className={canEdit ? EDITABLE : VALUE}
            options={machineOptions}
          >
            {machineName ? <bdi className="truncate">{machineName}</bdi> : empty}
          </Picker>
        </Property>

        <Property icon={IconHash} label={t("label.serialNo")}>
          {/* A registered machine's serial comes from its record. */}
          {canEdit && !unit ? (
            <div className="px-2">
              <InlineText
                key={`serial-${job.id}`}
                value={job.serialNo}
                onSave={(serialNo) => onPatch({ serialNo })}
                label={t("label.serialNo")}
                placeholder={t("job.empty")}
                singleLine
                ltr={job.serialNo !== ""}
                className="text-xs"
              />
            </div>
          ) : (
            <span className={VALUE}>{job.serialNo ? <Num>{job.serialNo}</Num> : empty}</span>
          )}
        </Property>

        <Property icon={IconCalendar} label={t("label.date")}>
          {canEdit ? (
            <DateInput
              bare
              value={job.date}
              onChange={(date) => date && onPatch({ date })}
              aria-label={t("label.date")}
              className="w-36 md:h-9"
            />
          ) : (
            <span className={VALUE}>
              <Num>{formatDate(job.date, locale)}</Num>
            </span>
          )}
        </Property>

        <Property icon={IconShieldCheck} label={t("label.warranty")}>
          <button
            type="button"
            role="switch"
            aria-checked={job.underWarranty}
            aria-label={t("label.warranty")}
            disabled={!canEdit}
            onClick={() => onPatch({ underWarranty: !job.underWarranty })}
            className={canEdit ? EDITABLE : VALUE}
          >
            <Badge tone={job.underWarranty ? "success" : "neutral"}>
              {t(job.underWarranty ? "job.yes" : "job.no")}
            </Badge>
            {unit?.warrantyEnd && (
              <span className="text-2xs text-muted">
                {t("serial.warrantyEnd")} <Num>{formatDate(unit.warrantyEnd, locale)}</Num>
              </span>
            )}
          </button>
        </Property>

        <Property icon={IconCoins} label={t("label.laborCharge")}>
          {canEdit ? (
            <Money currency={currency}>
              <InlineNumber
                value={job.laborCharge}
                onSave={(laborCharge) => onPatch({ laborCharge })}
                label={t("label.laborCharge")}
                className="w-auto min-w-10 max-w-36 [field-sizing:content] rtl:text-end"
              />
            </Money>
          ) : (
            <span className={VALUE}>
              <Num>{money(job.laborCharge)}</Num>
            </span>
          )}
        </Property>

        {unit?.soldAt && (
          <Property icon={IconCart} label={t("serial.soldOn")}>
            <span className={VALUE}>
              <Num>{formatDate(unit.soldAt, locale)}</Num>
              {unitInvoice && (
                <Link href={`/invoices/${unitInvoice.id}`} className="text-accent hover:underline">
                  <Num>{unitInvoice.number}</Num>
                </Link>
              )}
            </span>
          </Property>
        )}

        {invoice && (
          <Property icon={IconDocument} label={t("service.linkedInvoice")}>
            <Link href={`/invoices/${invoice.id}`} className={cn(EDITABLE, "text-accent")}>
              <Num>{invoice.number}</Num>
            </Link>
          </Property>
        )}
      </dl>

      <TextSection
        id={job.id}
        title={t("label.diagnosis")}
        value={job.diagnosis}
        placeholder={t("job.diagnosis")}
        disabled={!canEdit}
        onSave={(diagnosis) => onPatch({ diagnosis })}
      />

      <Section title={t("label.parts")}>
        {job.parts.length === 0 && !canEdit && <p className="text-xs text-faint">{t("label.none")}</p>}
        <ul>
          {job.parts.map((part) => {
            const locked = part.consumed || !canEdit;
            const name = itemLabel(part.itemId);
            return (
              <li key={part.id} className="flex items-center gap-2 min-h-12 py-1 hairline-b">
                <span className="min-w-0 flex-1">
                  <bdi className="block truncate text-xs">{name}</bdi>
                  <span className="flex items-center gap-2 text-2xs text-muted">
                    <Num>{money(part.unitPrice)}</Num>
                    {warehouses.length > 1 && !locked ? (
                      <Picker
                        label={t("label.warehouse")}
                        value={part.warehouseId}
                        onChange={(warehouseId) => patchPart(part.id, { warehouseId })}
                        className="min-h-6 truncate rounded-xs hover:bg-sunken hover:text-ink transition-colors"
                        options={warehouses.map((w) => ({ value: w.id, label: localName(w, locale) }))}
                      >
                        {localName(warehouses.find((w) => w.id === part.warehouseId), locale)}
                      </Picker>
                    ) : (
                      <span className="truncate">
                        {localName(warehouses.find((w) => w.id === part.warehouseId), locale)}
                      </span>
                    )}
                  </span>
                </span>
                {locked ? (
                  <Num className="px-2 text-xs">{formatNumber(part.qty, locale)}</Num>
                ) : (
                  <InlineNumber
                    value={part.qty}
                    min={1}
                    step="1"
                    onSave={(qty) => patchPart(part.id, { qty })}
                    label={`${t("label.qty")}: ${name}`}
                    className="w-14 text-center"
                  />
                )}
                <Num className="w-24 shrink-0 text-end rtl:text-start text-xs font-medium">
                  {money(part.qty * part.unitPrice)}
                </Num>
                <span className="shrink-0 w-16 flex justify-end">
                  {locked ? (
                    part.consumed && <Badge tone="success">{t("service.consumed")}</Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPatch({ parts: job.parts.filter((p) => p.id !== part.id) })}
                      aria-label={`${t("action.delete")}: ${name}`}
                      className="grid place-items-center size-11 md:size-8 rounded-sm text-faint hover:text-danger hover:bg-danger-soft transition-colors"
                    >
                      <IconClose size={16} />
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        {canEdit && (
          <Picker
            label={t("job.addPart")}
            onChange={addPart}
            search
            className="flex items-center gap-1.5 min-h-11 md:min-h-9 px-2 -mx-2 mt-1 rounded-sm text-xs text-muted hover:text-ink hover:bg-sunken data-[state=open]:bg-sunken transition-colors"
            options={items
              .filter((i) => i.itemType === "spare_part")
              .map((i) => ({
                value: i.id,
                label: `${localName(i, locale)} ${i.sku}`,
                node: <bdi>{localName(i, locale)}</bdi>,
                hint: t("job.onHand", { n: formatNumber(onHand[i.id] ?? 0, locale, 0) }),
              }))}
          >
            <IconPlus size={16} />
            {t("job.addPart")}
          </Picker>
        )}

        {(job.parts.length > 0 || job.laborCharge > 0) && (
          <div className="mt-2 flex flex-col gap-1 text-xs">
            <Total label={t("job.partsTotal")}>{money(partsTotal)}</Total>
            <Total label={t("label.laborCharge")}>{money(job.laborCharge)}</Total>
            <Total label={t("label.total")} strong>
              {job.underWarranty ? (
                <>
                  <span className="line-through font-normal text-faint me-2">
                    {money(partsTotal + job.laborCharge)}
                  </span>
                  {money(0)}
                </>
              ) : (
                money(partsTotal + job.laborCharge)
              )}
            </Total>
          </div>
        )}

        {!draft && ((unconsumed && canEdit) || billable) && (
          <div className="flex flex-wrap gap-2 mt-4">
            {unconsumed && canEdit && (
              <Button onClick={() => setConfirmParts(true)} disabled={pending}>
                {t("service.confirmParts")}
              </Button>
            )}
            {billable && (
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  // It comes back as a draft: nothing is issued and no stock
                  // moves, so the figures can still be corrected.
                  run(
                    () => invoiceJob(job.id),
                    (id) => router.push(`/invoices/${id}`),
                  )
                }
              >
                <IconDocument size={16} />
                {t("service.createInvoice")}
              </Button>
            )}
          </div>
        )}
      </Section>

      <TextSection
        id={job.id}
        title={t("label.notes")}
        value={job.notes}
        placeholder={t("job.notes")}
        disabled={!canEdit}
        onSave={(notes) => onPatch({ notes })}
      />

      {confirmParts &&
        createPortal(
          <Confirm
            open
            onClose={() => setConfirmParts(false)}
            onConfirm={() => {
              setConfirmParts(false);
              run(() => consumeParts(job.id), () => toast(t("msg.saved")));
            }}
            title={t("service.confirmParts")}
            message={t("service.confirmPartsHint")}
            confirmLabel={t("action.confirm")}
            tone="primary"
            pending={pending}
          />,
          document.body,
        )}
    </div>
  );
}

function Property({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] sm:grid-cols-[11rem_minmax(0,1fr)] items-start">
      <dt className="flex items-center gap-2 min-h-11 md:min-h-9 text-xs text-muted">
        <Icon size={17} className="shrink-0" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 pt-5 hairline-t">
      <h3 className="text-sm font-semibold mb-1">{title}</h3>
      {children}
    </section>
  );
}

function TextSection({
  id,
  title,
  value,
  placeholder,
  disabled,
  onSave,
}: {
  id: string;
  title: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  onSave: (next: string) => void;
}) {
  const { t } = useLocale();
  return (
    <Section title={title}>
      {disabled && !value ? (
        <p className="text-xs text-faint">{t("job.empty")}</p>
      ) : (
        <InlineText
          key={id}
          value={value}
          onSave={onSave}
          label={title}
          placeholder={placeholder}
          disabled={disabled}
          className="text-sm md:text-xs leading-relaxed"
        />
      )}
    </Section>
  );
}

function Total({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong ? "font-semibold" : "text-muted")}>
      <span>{label}</span>
      <Num>{children}</Num>
    </div>
  );
}

/** A currency mark beside a figure being edited. */
function Money({ currency, children }: { currency: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1">
      {children}
      <span className="text-2xs text-faint">{currency}</span>
    </span>
  );
}
