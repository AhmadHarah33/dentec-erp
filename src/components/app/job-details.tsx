"use client";

import { Fragment, useCallback, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { JobField, ServiceJob, ServicePart, ServiceStatus } from "@/lib/data/types";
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
import { applyChange, builtIn, isSection, type JobChange } from "@/lib/job-template";
import { FIELD_ICON } from "@/components/app/job-template-editor";
import { EDITABLE, Property, Section, TextSection, VALUE } from "@/components/app/record-fields";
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

export type JobPatch = JobChange;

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
    state.map((j) => (j.id === change.id ? applyChange(j, change.patch) : j)),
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

/**
 * A repair card, opened. Every value is edited where it is read and saves
 * itself. The same component is the floating window over the board, the full page,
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
  const canInvoice = useCan("invoices", "draft");
  const canOrder = useCan("purchasing", "edit");
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmParts, setConfirmParts] = useState(false);

  const { customers, items, users, units, warehouses, currency, onHand, invoices } = context;
  const { fields, title: question } = context.template;
  /** What the owner calls a field, or its usual name. */
  const name = (id: string) =>
    fields.find((f) => f.id === id)?.label ?? t(builtIn(id)?.labelKey ?? "label.name");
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
        plain: `${itemLabel(u.itemId)} · ${u.serialNo}`,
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

  const rows: Record<string, ReactNode> = {
    status: (
        <Property icon={IconLoader} label={name("status")}>
          <Picker
            label={name("status")}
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
    ),
    customer: (
        <Property icon={IconClinic} label={name("customer")}>
          <Picker
            label={name("customer")}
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
    ),
    technician: (
        <Property icon={IconUser} label={name("technician")}>
          <Picker
            label={name("technician")}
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
    ),
    machine: (
        <Property icon={IconWrench} label={name("machine")}>
          <Picker
            label={name("machine")}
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
    ),
    serial: (
        <Property icon={IconHash} label={name("serial")}>
          {/* A registered machine's serial comes from its record. */}
          {canEdit && !unit ? (
            <div className="flex items-center min-h-10 md:min-h-8 px-2 [&>*]:flex-1">
              <InlineText
                key={`serial-${job.id}`}
                value={job.serialNo}
                onSave={(serialNo) => onPatch({ serialNo })}
                label={name("serial")}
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
    ),
    date: (
        <Property icon={IconCalendar} label={name("date")}>
          {canEdit ? (
            <DateInput
              bare
              value={job.date}
              onChange={(date) => date && onPatch({ date })}
              aria-label={name("date")}
              className="w-36 h-10! md:h-8!"
            />
          ) : (
            <span className={VALUE}>
              <Num>{formatDate(job.date, locale)}</Num>
            </span>
          )}
        </Property>
    ),
    warranty: (
        <Property icon={IconShieldCheck} label={name("warranty")}>
          <button
            type="button"
            role="switch"
            aria-checked={job.underWarranty}
            aria-label={name("warranty")}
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
    ),
    labor: (
        <Property icon={IconCoins} label={name("labor")}>
          {canEdit ? (
            <Money currency={currency}>
              <InlineNumber
                value={job.laborCharge}
                onSave={(laborCharge) => onPatch({ laborCharge })}
                label={name("labor")}
                className="w-auto min-w-10 max-w-36 [field-sizing:content] rtl:text-end"
              />
            </Money>
          ) : (
            <span className={VALUE}>
              <Num>{money(job.laborCharge)}</Num>
            </span>
          )}
        </Property>
    ),
  };

  const sections: Record<string, ReactNode> = {
    diagnosis: (
      <TextSection
        id={job.id}
        title={name("diagnosis")}
        value={job.diagnosis}
        placeholder={t("job.diagnosis")}
        disabled={!canEdit}
        onSave={(diagnosis) => onPatch({ diagnosis })}
      />
    ),
    parts: (
      <Section title={name("parts")}>
        {job.parts.length === 0 && !canEdit && <p className="text-xs text-faint">{t("label.none")}</p>}
        <ul>
          {job.parts.map((part) => {
            const locked = part.consumed || !canEdit;
            const name = itemLabel(part.itemId);
            return (
              <li key={part.id} className="flex items-center gap-2 min-h-11 py-1 hairline-b">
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
            className="flex items-center gap-1.5 min-h-10 md:min-h-8 px-2 -mx-2 mt-1 rounded-sm text-xs text-muted hover:text-ink hover:bg-sunken data-[state=open]:bg-sunken transition-colors"
            options={items
              .filter((i) => i.itemType === "spare_part")
              .map((i) => ({
                value: i.id,
                label: `${localName(i, locale)} ${i.sku}`,
                plain: `${localName(i, locale)} (${formatNumber(onHand[i.id] ?? 0, locale, 0)})`,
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
    ),
    notes: (
      <TextSection
        id={job.id}
        title={name("notes")}
        value={job.notes}
        placeholder={t("job.notes")}
        disabled={!canEdit}
        onSave={(notes) => onPatch({ notes })}
      />
    ),
  };

  return (
    <div>
      <InlineText
        key={`title-${job.id}`}
        value={job.reportedFault}
        onSave={(reportedFault) => onPatch({ reportedFault })}
        label={t("label.fault")}
        placeholder={question ?? t("job.title")}
        required={!draft}
        disabled={!canEdit}
        autoFocus={draft}
        live={draft}
        className="text-2xl font-semibold leading-snug mb-2"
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

      <dl className="grid gap-y-0.5 sm:grid-cols-2 sm:gap-x-8">
        {fields
          .filter((f) => !isSection(f) && !f.hidden)
          .map((f) => (
            <Fragment key={f.id}>
              {rows[f.id] ?? (
                <CustomField
                  field={f}
                  value={job.custom?.[f.id]}
                  disabled={!canEdit}
                  onChange={(v) => onPatch({ custom: { [f.id]: v } })}
                />
              )}
            </Fragment>
          ))}

        {unit?.soldAt && (
          <Property icon={IconCart} label={t("serial.soldOn")}>
            <span className={cn(VALUE, "flex-wrap gap-y-0")}>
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

      {fields
        .filter((f) => isSection(f) && (!f.hidden || (f.id === "parts" && (job.parts.length > 0 || billable))))
        .map((f) => (
          <Fragment key={f.id}>{sections[f.id]}</Fragment>
        ))}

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

/** A field the owner added. */
function CustomField({
  field,
  value,
  disabled,
  onChange,
}: {
  field: JobField;
  value: string | number | boolean | undefined;
  disabled: boolean;
  onChange: (next: string | number | boolean | null) => void;
}) {
  const { t, locale } = useLocale();
  const label = field.label ?? "";
  const empty = <span className="text-faint">{t("job.empty")}</span>;
  const text = value === undefined ? "" : String(value);

  let control: ReactNode;
  if (field.type === "yesno") {
    control = (
      <button
        type="button"
        role="switch"
        aria-checked={value === true}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(value !== true)}
        className={disabled ? VALUE : EDITABLE}
      >
        <Badge tone={value === true ? "success" : "neutral"}>{t(value === true ? "job.yes" : "job.no")}</Badge>
      </button>
    );
  } else if (field.type === "choice") {
    control = (
      <Picker
        label={label}
        value={text}
        onChange={(v) => onChange(v || null)}
        clearLabel={t("job.empty")}
        disabled={disabled}
        className={disabled ? VALUE : EDITABLE}
        options={(field.options ?? []).map((o) => ({ value: o, label: o }))}
      >
        {text ? (
          <Badge tone="neutral">
            <bdi>{text}</bdi>
          </Badge>
        ) : (
          empty
        )}
      </Picker>
    );
  } else if (disabled) {
    control = (
      <span className={VALUE}>
        {!text ? (
          empty
        ) : field.type === "date" ? (
          <Num>{formatDate(text, locale)}</Num>
        ) : typeof value === "number" ? (
          <Num>{formatNumber(value, locale)}</Num>
        ) : (
          <bdi>{text}</bdi>
        )}
      </span>
    );
  } else if (field.type === "date") {
    control = (
      <DateInput
        bare
        value={text}
        onChange={(v) => onChange(v || null)}
        placeholder={t("job.empty")}
        aria-label={label}
        className="w-36 h-10! md:h-8!"
      />
    );
  } else if (field.type === "number") {
    control = (
      <InlineNumber
        value={typeof value === "number" ? value : null}
        onSave={onChange}
        onClear={() => onChange(null)}
        placeholder={t("job.empty")}
        label={label}
        className="w-full max-w-36 rtl:text-end"
      />
    );
  } else {
    control = (
      <div className="flex items-center min-h-10 md:min-h-8 px-2 [&>*]:flex-1">
        <InlineText
          value={text}
          onSave={(v) => onChange(v.trim() || null)}
          label={label}
          placeholder={t("job.empty")}
          className="text-xs"
        />
      </div>
    );
  }

  return (
    <Property icon={FIELD_ICON[field.type ?? "text"]} label={label}>
      {control}
    </Property>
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
