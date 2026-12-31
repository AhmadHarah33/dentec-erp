"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ServiceJob, ServiceStatus } from "@/lib/data/types";
import type { JobContext } from "@/lib/service-context";
import { useT } from "@/lib/i18n/context";
import type { Locale, MessageKey } from "@/lib/i18n";
import { SERVICE_STATUSES, SERVICE_TONE, serviceKey } from "@/lib/labels";
import { countedPhrase } from "@/lib/plural";
import { daysBetween, today } from "@/lib/dates";
import { deleteJob, saveJob } from "@/app/actions/service";
import { PageHeader } from "@/components/ui/page";
import { IconButton, LeadAction, ListToolbar } from "@/components/ui/list-toolbar";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { IconAdjust, IconBoard, IconList, IconMaximize, IconPlus, IconTrash } from "@/components/ui/icons";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import { Button, Num, Segmented, Select } from "@/components/ui/primitives";
import { Confirm } from "@/components/ui/modal";
import { RecordWindow } from "@/components/ui/record-window";
import { ServiceBoard } from "@/components/app/service-board";
import { JobTemplateEditor } from "@/components/app/job-template-editor";
import { applyChange } from "@/lib/job-template";
import { JobDetails, useJobs, type JobPatch } from "@/components/app/job-details";
import { useToast } from "@/components/ui/toast";
import { useCan, useMember } from "@/components/app/member-context";

const TOOL =
  "hit shrink-0 grid place-items-center size-9 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors";

/** A card that exists only on this screen until it is created. */
function blankJob(status: ServiceStatus, technicianId: string | null): ServiceJob {
  return {
    id: "draft",
    number: "",
    createdAt: "",
    updatedAt: "",
    closedAt: null,
    date: today(),
    customerId: "",
    machineItemId: null,
    machineLabel: "",
    serialNo: "",
    unitId: null,
    reportedFault: "",
    diagnosis: "",
    status,
    technicianId,
    laborCharge: 0,
    underWarranty: false,
    parts: [],
    notes: "",
  };
}

/**
 * The workshop, shaped like the workshop.
 *
 * A table sorted by date cannot answer the question this screen exists to
 * answer — what is stuck — because a job waiting three weeks on a part looks
 * exactly like one opened this morning. Columns by stage make that visible
 * without reading a single row.
 */
export function ServiceClient({
  jobs: saved,
  context,
  locale,
}: {
  jobs: ServiceJob[];
  context: JobContext;
  locale: Locale;
}) {
  const t = useT();
  const canEdit = useCan("service", "edit");
  const member = useMember();
  const toast = useToast();
  const { customers, users, shortages } = context;
  const { view, save: saveJobPatch, saving } = useJobs(saved);
  // Cards moved just now, newest last. A moved card goes to the top of its new
  // column at once; the server sorts it there too when the change arrives. It
  // counts only while the job is in that stage, so a refused move leaves no trace.
  const [moved, setMoved] = useState<{ id: string; status: ServiceStatus }[]>([]);
  const jobs = useMemo(() => {
    const rank = (j: ServiceJob) => moved.findIndex((m) => m.id === j.id && m.status === j.status);
    return moved.length ? [...view].sort((a, b) => rank(b) - rank(a)) : view;
  }, [view, moved]);
  const save = (id: string, patch: JobPatch) => {
    const { status } = patch;
    if (status && status !== jobs.find((j) => j.id === id)?.status) {
      setMoved((m) => [...m.filter((x) => x.id !== id), { id, status }]);
    }
    saveJobPatch(id, patch);
  };
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [technicianFilter, setTechnicianFilter] = useState("");
  const [whose, setWhose] = useState<"all" | "mine">("all");
  const [onlyShort, setOnlyShort] = useState(false);
  const [layout, setLayout] = useState<"board" | "list">("board");
  const [showDelivered, setShowDelivered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canShape = useCan("settings", "edit");
  const [shaping, setShaping] = useState(false);

  // The open card is in the address, so a refresh or a shared link keeps it.
  const params = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(() => params.get("job"));
  const openJob = jobs.find((j) => j.id === openId);
  useEffect(() => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get("job") ?? null) === openId || url.searchParams.has("new")) return;
    if (openId) url.searchParams.set("job", openId);
    else url.searchParams.delete("job");
    window.history.replaceState(null, "", url);
  }, [openId]);

  // A new card. Closing the panel keeps what was typed until it is created.
  const [draft, setDraft] = useState<ServiceJob | null>(null);
  const [drafting, setDrafting] = useState(false);

  function startDraft(status: ServiceStatus = "received") {
    setDraft((d) =>
      d ? { ...d, status } : blankJob(status, member.role === "technician" ? member.id : null),
    );
    setOpenId(null);
    setDrafting(true);
  }
  function show(id: string) {
    setDrafting(false);
    setOpenId(id);
  }
  function close() {
    setDrafting(false);
    setOpenId(null);
  }

  function create() {
    if (!draft) return;
    startTransition(async () => {
      const result = await saveJob(null, draft);
      if (!result.ok) {
        toast(t(result.errorKey as MessageKey), "danger");
        return;
      }
      toast(t("msg.saved"));
      setDraft(null);
      show(result.data);
    });
  }

  function remove() {
    if (!openJob) return;
    startTransition(async () => {
      const result = await deleteJob(openJob.id);
      setConfirmDelete(false);
      if (!result.ok) {
        toast(t(result.errorKey as MessageKey), "danger");
        return;
      }
      close();
      toast(t("msg.deleted"));
    });
  }

  const open = jobs.filter((j) => j.status !== "delivered");
  const short = open.filter((j) => shortages[j.id]).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((j) => {
      if (whose === "mine" && j.technicianId !== member.id) return false;
      if (onlyShort && !shortages[j.id]) return false;
      if (technicianFilter && j.technicianId !== technicianFilter) return false;
      if (!q) return true;
      const customer = customers.find((c) => c.id === j.customerId)?.name ?? "";
      return (
        j.number.toLowerCase().includes(q) ||
        j.machineLabel.toLowerCase().includes(q) ||
        j.reportedFault.toLowerCase().includes(q) ||
        j.serialNo.toLowerCase().includes(q) ||
        customer.toLowerCase().includes(q)
      );
    });
  }, [jobs, customers, query, technicianFilter, whose, onlyShort, shortages, member.id]);

  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? "—";

  useOpenFromUrl("job", () => {
    if (canEdit) startDraft();
  });

  const columns: Column<ServiceJob>[] = [
    {
      key: "fault",
      header: t("label.fault"),
      sort: (j) => j.reportedFault,
      render: (j) => j.reportedFault || j.machineLabel || customerName(j.customerId),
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
          {j.date >= today()
            ? t("service.today")
            : t("service.daysOpen", { d: countedPhrase(locale, "day", daysBetween(j.date, today())) })}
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
    <IconButton key={v} label={t(`service.${v}`)} active={layout === v} onClick={() => setLayout(v)}>
      {v === "board" ? <IconBoard size={18} /> : <IconList size={18} />}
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

      {/* Sideways, the two rows of controls share one line. */}
      <div className="sideways:flex sideways:items-start sideways:gap-3 sideways:[&>*:last-child]:flex-1">
      <div className="mb-3 pb-1.5 hairline-b sideways:pb-0 sideways:border-b-0! flex items-center justify-between sideways:gap-2">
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
            <label className="flex items-center gap-2 h-9 text-xs cursor-pointer">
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
            <Button variant="primary" onClick={() => startDraft()}>
              <IconPlus size={16} />
              {t("home.job")}
            </Button>
          )
        }
      />
      </div>

      {layout === "board" ? (
        <ServiceBoard
          jobs={filtered}
          customers={customers}
          users={users}
          shortages={shortages}
          template={context.template}
          showDelivered={showDelivered}
          openId={openId}
          readOnly={!canEdit}
          onOpen={show}
          onMove={(id, status) => save(id, { status })}
          onNew={canEdit ? startDraft : undefined}
        />
      ) : (
        <DataTable
          rows={showDelivered ? filtered : filtered.filter((j) => j.status !== "delivered")}
          columns={columns}
          rowKey={(j) => j.id}
          onRowClick={(j) => show(j.id)}
          selectedKey={openId}
          searchable={false}
          groups={groups}
          groupOf={(j) => j.status}
          emptyTitle={t("empty.service")}
        />
      )}

      {/* The open card, or a new one ------------------------------ */}
      <RecordWindow
        open={drafting || Boolean(openJob)}
        onClose={close}
        title={drafting ? t("page.service.new") : (openJob?.number ?? "")}
        tools={
          <>
            {canShape && (
              <button
                type="button"
                onClick={() => setShaping(true)}
                aria-label={t("template.edit")}
                title={t("template.edit")}
                className={TOOL}
              >
                <IconAdjust size={18} />
              </button>
            )}
            {!drafting && openJob && (
            <>
              {saving && (
                <span role="status" className="text-2xs text-faint px-1">
                  {t("job.saving")}
                </span>
              )}
              {canEdit && !openJob.invoiceId && !openJob.parts.some((p) => p.consumed) && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={t("action.delete")}
                  title={t("action.delete")}
                  className={TOOL}
                >
                  <IconTrash size={18} />
                </button>
              )}
              <Link
                href={"/service/" + openJob.id}
                aria-label={t("action.openFull")}
                title={t("action.openFull")}
                className={TOOL}
              >
                <IconMaximize size={18} />
              </Link>
            </>
            )}
          </>
        }
        footer={
          drafting && (
            <Button
              variant="primary"
              onClick={create}
              disabled={pending || !draft?.customerId || !draft.reportedFault.trim()}
            >
              {t("job.create")}
            </Button>
          )
        }
      >
        {drafting && draft ? (
          <JobDetails
            key="draft"
            draft
            job={draft}
            context={context}
            onPatch={(patch) => setDraft((d) => d && applyChange(d, patch))}
          />
        ) : (
          openJob && (
            <JobDetails
              key={openJob.id}
              job={openJob}
              context={context}
              onPatch={(patch) => save(openJob.id, patch)}
            />
          )
        )}
      </RecordWindow>

      {canShape && (
        <JobTemplateEditor open={shaping} onClose={() => setShaping(false)} template={context.template} />
      )}

      <Confirm
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title={t("msg.confirmDelete")}
        message={`${openJob?.reportedFault ?? ""} — ${t("msg.confirmDeleteHint")}`}
        confirmLabel={t("action.delete")}
        pending={pending}
      />
    </>
  );
}
