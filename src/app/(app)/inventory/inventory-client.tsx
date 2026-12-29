"use client";

import { useMemo, useState, useTransition } from "react";
import type { Category, CurrencyCode, Item, Warehouse } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { Locale, MessageKey } from "@/lib/i18n";
import { categoryPath, localName } from "@/lib/labels";
import { formatMoney, formatNumber } from "@/lib/money";
import { stockHealth } from "@/lib/stock";
import { today } from "@/lib/dates";
import { adjustStock, transferStock } from "@/app/actions/stock";
import { DetailRow, PageHeader } from "@/components/ui/page";
import { LeadAction } from "@/components/ui/list-toolbar";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { countedPhrase } from "@/lib/plural";
import {
  Button,
  Dot,
  Field,
  Input,
  Num,
  NumberInput,
  Select,
} from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { PageTabs } from "@/components/ui/tabs";
import { STOCK_TABS } from "@/lib/tabs";
import { Modal } from "@/components/ui/modal";
import { DateInput } from "@/components/ui/date-input";
import { useToast } from "@/components/ui/toast";
import { useCan } from "@/components/app/member-context";

export interface InventoryRow {
  item: Item;
  total: number;
  perWarehouse: Record<string, number>;
  value: number;
}

export function InventoryClient({
  rows,
  warehouses,
  categories,
  showCost,
  currency,
  startLow,
  locale,
}: {
  rows: InventoryRow[];
  warehouses: Warehouse[];
  categories: Category[];
  showCost: boolean;
  currency: CurrencyCode;
  /** Opens already narrowed to what is running out. */
  startLow: boolean;
  locale: Locale;
}) {
  const t = useT();
  // Courtesy only: adjustStock/transferStock refuse on their own.
  const canEdit = useCan("inventory", "edit");
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [onlyLow, setOnlyLow] = useState(startLow);
  const [typeFilter, setTypeFilter] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [viewing, setViewing] = useState<InventoryRow | null>(null);
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const [transferring, setTransferring] = useState<InventoryRow | null>(null);

  const defaultWarehouse = warehouses.find((w) => w.isDefault) ?? warehouses[0];

  const [adjustForm, setAdjustForm] = useState({
    warehouseId: defaultWarehouse?.id ?? "",
    qtyDelta: 0,
    date: today(),
    note: "",
  });
  const [transferForm, setTransferForm] = useState({
    fromWarehouseId: defaultWarehouse?.id ?? "",
    toWarehouseId: warehouses[1]?.id ?? "",
    qty: 1,
    date: today(),
    note: "",
  });

  const money = (n: number) => formatMoney(n, currency, locale);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (typeFilter && r.item.itemType !== typeFilter) return false;
        if (onlyLow && stockHealth(r.total, r.item.minStock) === "ok") return false;
        if (warehouseFilter && (r.perWarehouse[warehouseFilter] ?? 0) === 0) return false;
        return true;
      }),
    [rows, onlyLow, typeFilter, warehouseFilter],
  );

  const totals = useMemo(
    () => ({
      value: rows.reduce((s, r) => s + r.value, 0),
      low: rows.filter((r) => stockHealth(r.total, r.item.minStock) !== "ok").length,
    }),
    [rows],
  );

  function openAdjust(row: InventoryRow) {
    setAdjustForm({
      warehouseId: defaultWarehouse?.id ?? "",
      qtyDelta: 0,
      date: today(),
      note: "",
    });
    setError(null);
    setAdjusting(row);
  }

  function submitAdjust() {
    if (!adjusting) return;
    setError(null);
    startTransition(async () => {
      const result = await adjustStock({ ...adjustForm, itemId: adjusting.item.id });
      if (result.ok) {
        setAdjusting(null);
        toast(t("msg.saved"));
      }
      else setError(t(result.errorKey as MessageKey));
    });
  }

  function submitTransfer() {
    if (!transferring) return;
    setError(null);
    startTransition(async () => {
      const result = await transferStock({ ...transferForm, itemId: transferring.item.id });
      if (result.ok) {
        setTransferring(null);
        toast(t("msg.saved"));
      }
      else setError(t(result.errorKey as MessageKey));
    });
  }

  const columns: Column<InventoryRow>[] = [
    {
      key: "name",
      header: t("label.name"),
      sort: (r) => r.item.nameAr,
      search: (r) =>
        `${r.item.sku} ${r.item.nameAr} ${r.item.nameTr} ${r.item.brand} ${r.item.model} ` +
        categoryPath(categories.find((c) => c.id === r.item.categoryId), categories, locale),
      render: (r) => localName(r.item, locale),
    },
    {
      key: "sku",
      header: t("label.sku"),
      width: "130px",
      phone: "meta",
      sort: (r) => r.item.sku,
      render: (r) => <Num className="text-muted text-2xs">{r.item.sku}</Num>,
    },
    {
      key: "type",
      header: t("label.type"),
      width: "110px",
      phone: "meta",
      sort: (r) => r.item.itemType,
      excel: (r) => t(`scope.${r.item.itemType}` as MessageKey),
      render: (r) => (
        <span className="text-muted text-2xs">{t(`scope.${r.item.itemType}` as MessageKey)}</span>
      ),
    },
    ...warehouses.map<Column<InventoryRow>>((w) => ({
      key: "w-" + w.id,
      header: localName(w, locale),
      align: "end",
      width: "96px",
      tertiary: true,
      sort: (r) => r.perWarehouse[w.id] ?? 0,
      render: (r) => {
        const qty = r.perWarehouse[w.id] ?? 0;
        return (
          <Num className={qty === 0 ? "text-faint" : "text-muted"}>
            {formatNumber(qty, locale)}
          </Num>
        );
      },
    })),
    {
      key: "total",
      header: t("label.onHand"),
      align: "end",
      width: "110px",
      phone: "value",
      sort: (r) => r.total,
      render: (r) => {
        const health = stockHealth(r.total, r.item.minStock);
        return (
          <Dot tone={health === "out" ? "danger" : health === "low" ? "warn" : "success"}>
            <Num className="font-semibold">
              {formatNumber(r.total, locale)}
            </Num>
          </Dot>
        );
      },
    },
    {
      key: "min",
      header: t("label.minStock"),
      align: "end",
      width: "80px",
      tertiary: true,
      sort: (r) => r.item.minStock,
      render: (r) => (
        <Num className="text-faint text-2xs">{formatNumber(r.item.minStock, locale)}</Num>
      ),
    },
    {
      key: "value",
      header: t("label.value"),
      align: "end",
      width: "120px",
      sort: (r) => r.value,
      render: (r) => <Num className="text-muted">{money(r.value)}</Num>,
    },
  ];

  const lead = (
    <>
      {showCost && (
        <>
          {t("dash.stockValue")}{" "}
          <Num className="font-semibold text-ink">{money(totals.value)}</Num>
          {". "}
        </>
      )}
      {totals.low > 0 ? (
        <LeadAction tone="warn" pressed={onlyLow} onClick={() => setOnlyLow((v) => !v)}>
          {t("lead.reorder", { d: countedPhrase(locale, "item", totals.low) })}
        </LeadAction>
      ) : (
        t("empty.lowStock")
      )}
    </>
  );

  return (
    <>
      <PageHeader title={t("page.inventory.title")} subtitle={lead} />
      <PageTabs tabs={STOCK_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        exportName={t("nav.inventory")}
        rows={filtered}
        columns={showCost ? columns : columns.filter((c) => c.key !== "value")}
        rowKey={(r) => r.item.id}
        onRowClick={setViewing}
        selectedKey={viewing?.item.id}
        filtersActive={Boolean(onlyLow || typeFilter || warehouseFilter)}
        pageSize={30}
        emptyTitle={t("empty.items")}
        filters={
          <>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-36"
              aria-label={t("label.type")}
            >
              <option value="">{t("label.all")}</option>
              <option value="product">{t("scope.product")}</option>
              <option value="spare_part">{t("scope.spare_part")}</option>
            </Select>
            <Select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="w-40"
              aria-label={t("label.warehouse")}
            >
              <option value="">{t("label.all")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localName(w, locale)}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 h-11 md:h-10 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={onlyLow}
                onChange={(e) => setOnlyLow(e.target.checked)}
                className="accent-[var(--color-accent)]"
              />
              {t("page.inventory.onlyLow")}
            </label>
          </>
        }
      />

      <Drawer
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? localName(viewing.item, locale) : ""}
        meta={viewing?.item.sku}
        footer={
          viewing && canEdit ? (
            <>
              {warehouses.length > 1 && (
                <Button
                  onClick={() => {
                    setError(null);
                    setTransferForm((f) => ({ ...f, qty: 1, date: today() }));
                    setTransferring(viewing);
                    setViewing(null);
                  }}
                >
                  {t("action.transfer")}
                </Button>
              )}
              <Button
                variant="primary"
                onClick={() => {
                  openAdjust(viewing);
                  setViewing(null);
                }}
              >
                {t("action.adjust")}
              </Button>
            </>
          ) : undefined
        }
      >
        {viewing && (
          <>
            <DrawerSection title={t("label.onHand")}>
              {warehouses.map((w) => (
                <DetailRow key={w.id} label={localName(w, locale)}>
                  <Num>{formatNumber(viewing.perWarehouse[w.id] ?? 0, locale)}</Num>
                </DetailRow>
              ))}
              <DetailRow label={t("label.total")}>
                <Num className="font-semibold">{formatNumber(viewing.total, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.minStock")}>
                <Num>{formatNumber(viewing.item.minStock, locale)}</Num>
              </DetailRow>
            </DrawerSection>
            <DrawerSection title={t("label.aboutItem")}>
              <DetailRow label={t("label.category")}>
                {categoryPath(
                  categories.find((c) => c.id === viewing.item.categoryId),
                  categories,
                  locale,
                )}
              </DetailRow>
              {viewing.item.brand && (
                <DetailRow label={t("label.brand")}>{viewing.item.brand}</DetailRow>
              )}
              {viewing.item.model && (
                <DetailRow label={t("label.model")}>{viewing.item.model}</DetailRow>
              )}
              {showCost && (
                <DetailRow label={t("dash.stockValue")}>
                  <Num>{money(viewing.value)}</Num>
                </DetailRow>
              )}
            </DrawerSection>
          </>
        )}
      </Drawer>

      {/* Adjustment ------------------------------------------------ */}
      <Modal
        open={adjusting !== null}
        onClose={() => setAdjusting(null)}
        title={t("action.adjust")}
        description={adjusting ? localName(adjusting.item, locale) : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjusting(null)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submitAdjust} disabled={pending}>
              {t("action.save")}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("label.warehouse")}>
            <Select
              value={adjustForm.warehouseId}
              onChange={(e) => setAdjustForm({ ...adjustForm, warehouseId: e.target.value })}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localName(w, locale)}
                  {adjusting ? ` — ${formatNumber(adjusting.perWarehouse[w.id] ?? 0, locale)}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("label.date")}>
            <DateInput
              value={adjustForm.date}
              onChange={(v) => setAdjustForm({ ...adjustForm, date: v })}
            />
          </Field>
          <Field
            label={t("label.quantity")}
            hint="+ / −"
            className="sm:col-span-2"
          >
            <NumberInput
              value={adjustForm.qtyDelta}
              step="1"
              onChange={(e) => setAdjustForm({ ...adjustForm, qtyDelta: Number(e.target.value) })}
            />
          </Field>
          <Field label={t("label.notes")} className="sm:col-span-2">
            <Input
              value={adjustForm.note}
              onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
            />
          </Field>
        </div>
        {error && <p className="text-2xs text-danger mt-3">{error}</p>}
      </Modal>

      {/* Transfer -------------------------------------------------- */}
      <Modal
        open={transferring !== null}
        onClose={() => setTransferring(null)}
        title={t("action.transfer")}
        description={transferring ? localName(transferring.item, locale) : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTransferring(null)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submitTransfer} disabled={pending}>
              {t("action.transfer")}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("action.transfer")}>
            <Select
              value={transferForm.fromWarehouseId}
              onChange={(e) =>
                setTransferForm({ ...transferForm, fromWarehouseId: e.target.value })
              }
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localName(w, locale)}
                  {transferring
                    ? ` — ${formatNumber(transferring.perWarehouse[w.id] ?? 0, locale)}`
                    : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("label.warehouse")}>
            <Select
              value={transferForm.toWarehouseId}
              onChange={(e) => setTransferForm({ ...transferForm, toWarehouseId: e.target.value })}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localName(w, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("label.quantity")}>
            <NumberInput
              value={transferForm.qty}
              min={1}
              onChange={(e) => setTransferForm({ ...transferForm, qty: Number(e.target.value) })}
            />
          </Field>
          <Field label={t("label.date")}>
            <DateInput
              value={transferForm.date}
              onChange={(v) => setTransferForm({ ...transferForm, date: v })}
            />
          </Field>
          <Field label={t("label.notes")} className="sm:col-span-2">
            <Input
              value={transferForm.note}
              onChange={(e) => setTransferForm({ ...transferForm, note: e.target.value })}
            />
          </Field>
        </div>
        {error && <p className="text-2xs text-danger mt-3">{error}</p>}
      </Modal>
    </>
  );
}
