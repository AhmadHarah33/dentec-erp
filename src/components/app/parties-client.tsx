"use client";

import { useCallback, useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import type { CurrencyCode, Party } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import { saveParty, updateParty } from "@/app/actions/parties";
import { PageHeader } from "@/components/ui/page";
import { LeadAction } from "@/components/ui/list-toolbar";
import { PageTabs } from "@/components/ui/tabs";
import { PURCHASING_TABS } from "@/lib/tabs";
import { Button, Num } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { RecordWindow } from "@/components/ui/record-window";
import { IconMaximize, IconPlus } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useCan } from "@/components/app/member-context";
import { PartyDetails, type PartyFields } from "@/components/app/party-details";

export interface PartyRow {
  party: Party;
  balance: number;
  documents: number;
}

const TOOL =
  "hit shrink-0 grid place-items-center size-9 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors";

/** Letters and digits only, so spacing and dots do not hide a repeat. */
const plain = (name: string) => name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function PartiesClient({
  which,
  title,
  newLabel,
  rows: saved,
  currency,
  locale,
}: {
  which: "customers" | "suppliers";
  title: string;
  newLabel: string;
  rows: PartyRow[];
  currency: CurrencyCode;
  locale: string;
}) {
  const t = useT();
  const toast = useToast();
  // Only customers are billed, so only customers carry a billing regime.
  const isCustomer = which === "customers";
  // Customers and suppliers sit in different areas of the permission table.
  const canEdit = useCan(isCustomer ? "customers" : "purchasing", "edit");
  const [pending, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PartyFields | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [onlyOver, setOnlyOver] = useState(false);

  // An edit shows at once and is saved behind it.
  const [rows, apply] = useOptimistic(saved, (state: PartyRow[], change: { id: string; patch: Partial<PartyFields> }) =>
    state.map((r) => (r.party.id === change.id ? { ...r, party: { ...r.party, ...change.patch } } : r)),
  );
  const viewing = rows.find((r) => r.party.id === openId);

  const money = (n: number) => formatMoney(n, currency, locale);
  const isOver = (r: PartyRow) => r.party.creditLimit > 0 && r.balance > r.party.creditLimit;
  const visible = useMemo(
    () => rows.filter((r) => (showInactive || r.party.active) && (!onlyOver || isOver(r))),
    [rows, showInactive, onlyOver],
  );
  const owed = useMemo(() => rows.reduce((s, r) => s + Math.max(r.balance, 0), 0), [rows]);
  const overLimit = useMemo(() => rows.filter((r) => r.party.active && isOver(r)).length, [rows]);

  function openNew() {
    // Suggest the next code in the existing series so numbering stays tidy.
    const prefix = which === "customers" ? "C-" : "S-";
    const highest = rows
      .map((r) => Number.parseInt(r.party.code.replace(prefix, ""), 10))
      .filter((n) => Number.isFinite(n))
      .reduce((a, b) => Math.max(a, b), which === "customers" ? 1000 : 2000);

    setOpenId(null);
    setDraft({
      code: prefix + (highest + 1),
      name: "",
      kind: which === "suppliers" ? "dealer" : "clinic",
      contactPerson: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      taxNumber: "",
      creditLimit: 0,
      notes: "",
      active: true,
      // The company sells in Syria; a Turkish customer is the exception.
      ...(isCustomer ? { billingRegion: "SY" as const } : {}),
    });
  }

  const close = useCallback(() => {
    setOpenId(null);
    setDraft(null);
  }, []);

  function save(id: string, patch: Partial<PartyFields>) {
    startTransition(async () => {
      apply({ id, patch });
      const result = await updateParty(which, id, patch);
      if (!result.ok) toast(t(result.errorKey as MessageKey), "danger");
    });
  }

  function create() {
    if (!draft) return;
    startTransition(async () => {
      const result = await saveParty(which, null, draft);
      if (!result.ok) {
        toast(t(result.errorKey as MessageKey), "danger");
        return;
      }
      setDraft(null);
      toast(t("msg.saved"));
    });
  }

  useOpenFromUrl(isCustomer ? "customer" : "supplier", () => {
    if (canEdit) openNew();
  });

  // "Edit" on a customer's own page lands here with that customer named.
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("open");
    if (!id) return;
    setOpenId(id);
    url.searchParams.delete("open");
    window.history.replaceState(null, "", url);
  }, []);

  const typed = plain(draft?.name ?? "");
  const similar = typed.length > 2 ? rows.find((r) => plain(r.party.name) === typed)?.party.name : undefined;

  const columns: Column<PartyRow>[] = [
    {
      key: "name",
      header: t("label.name"),
      sort: (r) => r.party.name,
      search: (r) =>
        `${r.party.name} ${r.party.code} ${r.party.contactPerson} ${r.party.phone} ${r.party.email} ${r.party.city}`,
      render: (r) => (
        <span className={r.party.active ? "" : "text-muted line-through"}>{r.party.name}</span>
      ),
    },
    {
      key: "kind",
      header: t("label.type"),
      width: "100px",
      phone: "meta",
      sort: (r) => r.party.kind,
      excel: (r) => t(`kind.${r.party.kind}` as MessageKey),
      render: (r) => (
        <span className="text-muted text-2xs">{t(`kind.${r.party.kind}` as MessageKey)}</span>
      ),
    },
    {
      key: "city",
      header: t("label.city"),
      width: "120px",
      phone: "meta",
      sort: (r) => r.party.city,
      render: (r) => <span className="text-muted text-2xs">{r.party.city || "—"}</span>,
    },
    {
      key: "phone",
      header: t("label.phone"),
      width: "160px",
      tertiary: true,
      excel: (r) => r.party.phone,
      render: (r) => <Num className="text-muted text-2xs">{r.party.phone || "—"}</Num>,
    },
    {
      key: "documents",
      header: which === "customers" ? t("nav.invoices") : t("nav.purchases"),
      align: "end",
      width: "90px",
      tertiary: true,
      sort: (r) => r.documents,
      render: (r) => <Num className="text-muted">{r.documents}</Num>,
    },
    {
      key: "balance",
      header: t("label.balance"),
      align: "end",
      width: "130px",
      sort: (r) => r.balance,
      // Nothing owed is nothing to read on a phone.
      phoneRender: (r) =>
        Math.abs(r.balance) > 0.005 ? (
          <Num className={isOver(r) ? "text-danger font-medium" : "font-medium"}>{money(r.balance)}</Num>
        ) : null,
      render: (r) => {
        const over = isOver(r);
        return (
          <Num
            className={
              over
                ? "text-danger font-medium"
                : r.balance > 0.005
                  ? "font-medium"
                  : "text-faint"
            }
            // Flag anyone past the credit limit we granted them.
            title={over ? t("label.creditLimit") : undefined}
          >
            {Math.abs(r.balance) > 0.005 ? money(r.balance) : "—"}
          </Num>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={title}
        subtitle={
          <>
            {t(isCustomer ? "lead.owedToUs" : "lead.weOwe")}{" "}
            <Num className="font-semibold text-ink">{money(owed)}</Num>
            {". "}
            {overLimit > 0 && (
              <LeadAction pressed={onlyOver} onClick={() => setOnlyOver((v) => !v)}>
                {t("lead.overLimit", { n: overLimit })}
              </LeadAction>
            )}
          </>
        }
      />
      {!isCustomer && (
        <PageTabs tabs={PURCHASING_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />
      )}

      <DataTable
        exportName={t(which === "customers" ? "nav.customers" : "nav.suppliers")}
        rows={visible}
        columns={columns}
        rowKey={(r) => r.party.id}
        onRowClick={(r) => setOpenId(r.party.id)}
        selectedKey={openId ?? undefined}
        filtersActive={showInactive || onlyOver}
        action={
          canEdit && (
            <Button variant="primary" onClick={openNew}>
              <IconPlus size={16} />
              {newLabel}
            </Button>
          )
        }
        emptyTitle={which === "customers" ? t("empty.customers") : t("empty.suppliers")}
        emptyAction={
          canEdit && (
            <Button variant="primary" onClick={openNew}>
              {newLabel}
            </Button>
          )
        }
        filters={
          <label className="flex items-center gap-2 hit h-9 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="accent-[var(--color-accent)]"
            />
            {t("label.inactive")}
          </label>
        }
      />

      <RecordWindow
        open={draft !== null || viewing !== undefined}
        onClose={close}
        title={draft ? newLabel : (viewing?.party.code ?? "")}
        tools={
          viewing && (
            <>
              {pending && (
                <span role="status" className="text-2xs text-faint px-1">
                  {t("job.saving")}
                </span>
              )}
              <Link
                href={`/${which}/${viewing.party.id}`}
                aria-label={t("action.openFull")}
                title={t("action.openFull")}
                className={TOOL}
              >
                <IconMaximize size={18} />
              </Link>
            </>
          )
        }
        footer={
          draft && (
            <Button variant="primary" onClick={create} disabled={pending || !draft.name.trim()}>
              {t(`party.create.${which}`)}
            </Button>
          )
        }
      >
        {draft ? (
          <PartyDetails
            key="draft"
            draft
            which={which}
            party={draft}
            similar={similar}
            currency={currency}
            canEdit
            onPatch={(patch) => setDraft((d) => d && { ...d, ...patch })}
          />
        ) : (
          viewing && (
            <PartyDetails
              key={viewing.party.id}
              which={which}
              party={viewing.party}
              money={viewing}
              currency={currency}
              canEdit={canEdit}
              onPatch={(patch) => save(viewing.party.id, patch)}
            />
          )
        )}
      </RecordWindow>
    </>
  );
}
