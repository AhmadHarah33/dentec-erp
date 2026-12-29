"use client";

import { useMemo, useState, useTransition } from "react";
import type { Customer, Item, MachineUnit, ServiceJob, User } from "@/lib/data/types";
import { warrantyState } from "@/lib/warranty";
import { useT } from "@/lib/i18n/context";
import type { Locale, MessageKey } from "@/lib/i18n";
import { localName, SERVICE_STATUSES, SERVICE_TONE, serviceKey } from "@/lib/labels";
import { countedPhrase } from "@/lib/plural";
import { daysBetween, today } from "@/lib/dates";
import { saveJob } from "@/app/actions/service";
import { PageHeader } from "@/components/ui/page";
import { IconButton, LeadAction, ListToolbar } from "@/components/ui/list-toolbar";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { IconBoard, IconList, IconPlus } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import {
  Button,
  Field,
  Input,
  Num,
  NumberInput,
  Segmented,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { ServiceBoard } from "@/components/app/service-board";
import { DateInput } from "@/components/ui/date-input";
import { useToast } from "@/components/ui/toast";
import { useCan, useMember } from "@/components/app/member-context";

/**
 * The workshop, shaped like the workshop.
 *
 * A table sorted by date cannot answer the question this screen exists to
 * answer — what is stuck — because a job waiting three weeks on a part looks
 * exactly like one opened this morning. Columns by stage make that visible
 * without reading a single row.
 */
export function ServiceClient({
  jobs,
  customers,
  items,
  users,
  units,
  shortages,
  locale,
}: {
  jobs: ServiceJob[];
  customers: Customer[];
  items: Item[];
  users: User[];
  /** Machines sold through the ERP, so a job can point at the exact one. */
  units: MachineUnit[];
  /** Job id → how many distinct parts it is short. Computed on the server. */
  shortages: Record<string, number>;
  locale: Locale;
}) {
  const t = useT();
  const canEdit = useCan("service", "edit");
  const member = useMember();
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [technicianFilter, setTechnicianFilter] = useState("");
  const [whose, setWhose] = useState<"all" | "mine">("all");
  const [onlyShort, setOnlyShort] = useState(false);
  const [view, setView] = useState<"board" | "list">("board");
  const [showDelivered, setShowDelivered] = useState(false);
  const [newJobOpen, setNewJobOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newJobForm, setNewJobForm] = useState({
    customerId: "",
    machineItemId: "",
    machineLabel: "",
    serialNo: "",
    unitId: "",
    reportedFault: "",
    technicianId: "",
    date: today(),
    laborCharge: 0,
    underWarranty: false,
  });

  // The chosen customer's registered machines.
  const customerUnits = useMemo(
    () => units.filter((u) => newJobForm.customerId && u.customerId === newJobForm.customerId),
    [units, newJobForm.customerId],
  );
  function pickUnit(unitId: string) {
    const unit = units.find((u) => u.id === unitId);
    if (!unit) {
      setNewJobForm({ ...newJobForm, unitId: "" });
      return;
    }
    const item = items.find((i) => i.id === unit.itemId);
    setNewJobForm({
      ...newJobForm,
      unitId,
      machineItemId: unit.itemId,
      machineLabel: item ? localName(item, locale) : newJobForm.machineLabel,
      serialNo: unit.serialNo,
      // Suggested from the warranty end; the person can still untick it.
      underWarranty: warrantyState(unit, newJobForm.date) === "active",
    });
  }

  const open = jobs.filter((j) => j.status !== "delivered");
  const short = open.filter((j) => (shortages[j.id] ?? 0) > 0).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((j) => {
      if (whose === "mine" && j.technicianId !== member.id) return false;
      if (onlyShort && !(shortages[j.id] > 0)) return false;
      if (technicianFilter && j.technicianId !== technicianFilter) return false;
      if (!q) return true;
      const customer = customers.find((c) => c.id === j.customerId)?.name ?? "";
      return (
        j.number.toLowerCase().includes(q) ||
        j.machineLabel.toLowerCase().includes(q) ||
        j.serialNo.toLowerCase().includes(q) ||
        customer.toLowerCase().includes(q)
      );
    });
  }, [jobs, customers, query, technicianFilter, whose, onlyShort, shortages, member.id]);

  function submitNewJob() {
    setError(null);
    startTransition(async () => {
      const result = await saveJob(null, {
        customerId: newJobForm.customerId,
        machineItemId: newJobForm.machineItemId || null,
        machineLabel: newJobForm.machineLabel,
        serialNo: newJobForm.serialNo,
        unitId: newJobForm.unitId || null,
        reportedFault: newJobForm.reportedFault,
        diagnosis: "",
        status: "received",
        technicianId: newJobForm.technicianId || null,
        laborCharge: newJobForm.laborCharge,
        underWarranty: newJobForm.underWarranty,
        parts: [],
        notes: "",
        date: newJobForm.date,
      });

      if (result.ok) {
        toast(t("msg.saved"));
        setNewJobOpen(false);
        setNewJobForm({
          customerId: "",
          machineItemId: "",
          machineLabel: "",
          serialNo: "",
          unitId: "",
          reportedFault: "",
          technicianId: "",
          date: today(),
          laborCharge: 0,
          underWarranty: false,
        });
      } else {
        setError(t(result.errorKey as MessageKey));
      }
    });
  }

  const productItems = items.filter((i) => i.itemType === "product");
  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? "—";

  function openNewJob() {
    setError(null);
    setNewJobOpen(true);
  }
  useOpenFromUrl("job", () => {
    if (canEdit) openNewJob();
  });

  const columns: Column<ServiceJob>[] = [
    {
      key: "machine",
      header: t("label.machine"),
      sort: (j) => j.machineLabel,
      render: (j) => j.machineLabel || j.reportedFault || customerName(j.customerId),
    },
    {
      key: "customer",
      header: t("label.customer"),
      width: "220px",
      phone: "meta",
      sort: (j) => customerName(j.customerId),
      render: (j) => (
        <span className="block md:max-w-52 truncate text-2xs text-muted">
          {customerName(j.customerId)}
        </span>
      ),
    },
    {
      key: "technician",
      header: t("label.technician"),
      width: "150px",
      tertiary: true,
      render: (j) => (
        <span className="text-2xs text-muted">
          {users.find((u) => u.id === j.technicianId)?.name ?? "—"}
        </span>
      ),
    },
    {
      key: "number",
      header: t("label.number"),
      width: "140px",
      tertiary: true,
      sort: (j) => j.number,
      render: (j) => <Num className="text-2xs text-muted">{j.number}</Num>,
    },
    {
      key: "age",
      header: t("label.date"),
      width: "120px",
      phone: "tag",
      sort: (j) => j.date,
      render: (j) => (
        <span className="text-2xs text-muted">
          {t("service.daysOpen", { d: countedPhrase(locale, "day", daysBetween(j.date, today())) })}
        </span>
      ),
    },
  ];
  const groups: RowGroup[] = SERVICE_STATUSES.map((s) => ({
    key: s,
    label: t(serviceKey(s)),
    tone: SERVICE_TONE[s],
  }));

  const viewSwitch = (["board", "list"] as const).map((v) => (
    <IconButton key={v} label={t(`service.${v}`)} active={view === v} onClick={() => setView(v)}>
      {v === "board" ? <IconBoard size={20} /> : <IconList size={20} />}
    </IconButton>
  ));

  return (
    <>
      <PageHeader
        title={t("page.service.title")}
        subtitle={
          <>
            {t("lead.openJobs", { d: countedPhrase(locale, "job", open.length) })}{" "}
            {short > 0 && (
              <LeadAction tone="warn" pressed={onlyShort} onClick={() => setOnlyShort((v) => !v)}>
                {t("lead.jobsShort", { d: countedPhrase(locale, "job", short) })}
              </LeadAction>
            )}
          </>
        }
      />

      <div className="mb-3 pb-2 hairline-b flex items-center justify-between">
        <Segmented
          value={whose}
          onChange={setWhose}
          ariaLabel={t("label.technician")}
          options={[
            { value: "all", label: t("label.all") },
            { value: "mine", label: t("service.mine") },
          ]}
        />
        <div className="flex gap-1">{viewSwitch}</div>
      </div>

      <ListToolbar
        query={query}
        onQuery={setQuery}
        filtersActive={Boolean(technicianFilter || showDelivered)}
        filters={
          <>
            <Select
              value={technicianFilter}
              onChange={(e) => setTechnicianFilter(e.target.value)}
              className="w-48"
              aria-label={t("label.technician")}
            >
              <option value="">
                {t("label.technician")}: {t("label.all")}
              </option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 h-11 md:h-10 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={showDelivered}
                onChange={(e) => setShowDelivered(e.target.checked)}
                className="accent-[var(--color-accent)]"
              />
              {t("service.showDelivered")}
            </label>
          </>
        }
        action={
          canEdit && (
            <Button variant="primary" onClick={openNewJob}>
              <IconPlus size={18} />
              {t("home.job")}
            </Button>
          )
        }
      />

      {view === "board" ? (
        <ServiceBoard
          jobs={filtered}
          customers={customers}
          users={users}
          shortages={shortages}
          showDelivered={showDelivered}
          readOnly={!canEdit}
          onNew={canEdit ? openNewJob : undefined}
        />
      ) : (
        <DataTable
          rows={showDelivered ? filtered : filtered.filter((j) => j.status !== "delivered")}
          columns={columns}
          rowKey={(j) => j.id}
          onRowClick={(j) => router.push("/service/" + j.id)}
          searchable={false}
          avatar={(j) => customerName(j.customerId)}
          groups={groups}
          groupOf={(j) => j.status}
          emptyTitle={t("empty.service")}
        />
      )}

      {/* New Job Modal -------------------------------------------- */}
      <Modal
        open={newJobOpen}
        onClose={() => setNewJobOpen(false)}
        title={t("page.service.new")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewJobOpen(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submitNewJob} disabled={pending}>
              {t("action.save")}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("label.customer")} required className="sm:col-span-2">
            <Select
              value={newJobForm.customerId}
              onChange={(e) =>
                setNewJobForm({ ...newJobForm, customerId: e.target.value, unitId: "" })
              }
            >
              <option value="">—</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>

          {customerUnits.length > 0 && (
            <Field label={t("serial.unit")} className="sm:col-span-2">
              <Select value={newJobForm.unitId} onChange={(e) => pickUnit(e.target.value)}>
                <option value="">{t("serial.unitNone")}</option>
                {customerUnits.map((u) => {
                  const item = items.find((i) => i.id === u.itemId);
                  return (
                    <option key={u.id} value={u.id}>
                      {(item ? localName(item, locale) : "") + " · " + u.serialNo}
                    </option>
                  );
                })}
              </Select>
            </Field>
          )}

          <Field label={t("label.machine")} className="sm:col-span-2">
            <Select
              value={newJobForm.machineItemId}
              onChange={(e) => {
                const itemId = e.target.value;
                const item = items.find((i) => i.id === itemId);
                setNewJobForm({
                  ...newJobForm,
                  machineItemId: itemId,
                  machineLabel: item ? localName(item, locale) : "",
                });
              }}
            >
              <option value="">—</option>
              {productItems.map((i) => (
                <option key={i.id} value={i.id}>
                  {localName(i, locale)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t("label.serialNo")}>
            <Input
              dir="ltr"
              value={newJobForm.serialNo}
              onChange={(e) => setNewJobForm({ ...newJobForm, serialNo: e.target.value })}
            />
          </Field>

          <Field label={t("label.date")}>
            <DateInput
              value={newJobForm.date}
              onChange={(v) => setNewJobForm({ ...newJobForm, date: v })}
            />
          </Field>

          <Field label={t("label.fault")} required className="sm:col-span-2">
            <Textarea
              value={newJobForm.reportedFault}
              onChange={(e) => setNewJobForm({ ...newJobForm, reportedFault: e.target.value })}
              rows={3}
            />
          </Field>

          <Field label={t("label.technician")}>
            <Select
              value={newJobForm.technicianId}
              onChange={(e) => setNewJobForm({ ...newJobForm, technicianId: e.target.value })}
            >
              <option value="">—</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t("label.laborCharge")}>
            <NumberInput
              value={newJobForm.laborCharge}
              onChange={(e) =>
                setNewJobForm({ ...newJobForm, laborCharge: Number(e.target.value) })
              }
              step="0.01"
            />
          </Field>

          <label className="flex items-center gap-1.5 sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={newJobForm.underWarranty}
              onChange={(e) =>
                setNewJobForm({ ...newJobForm, underWarranty: e.target.checked })
              }
              className="accent-[var(--color-accent)]"
            />
            <span className="text-xs">{t("label.warranty")}</span>
          </label>
        </div>
        {error && <p className="text-2xs text-danger mt-3">{error}</p>}
      </Modal>
    </>
  );
}
