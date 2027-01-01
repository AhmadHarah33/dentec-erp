"use client";

import { useMemo, useState, useTransition } from "react";
import type {
  Category,
  CategoryScope,
  CurrencyCode,
  Item,
  ItemType,
  Unit,
} from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { categoryPath, localName, UNITS, categoryTree } from "@/lib/labels";
import { compareNames } from "@/lib/sort";
import { formatMoney, formatNumber } from "@/lib/money";
import { stockHealth } from "@/lib/stock";
import { deleteItem, saveCategory, saveItem } from "@/app/actions/catalog";
import { PageHeader } from "@/components/ui/page";
import {
  Badge,
  Button,
  Field,
  Input,
  Num,
  NumberInput,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { RecordWindow } from "@/components/ui/record-window";
import { Modal, Confirm } from "@/components/ui/modal";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { DetailRow } from "@/components/ui/page";
import { StockCount } from "@/components/app/stock-count";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { PageTabs } from "@/components/ui/tabs";
import { STOCK_TABS } from "@/lib/tabs";
import { IconChevronDown, IconPlus, IconTag } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useCan } from "@/components/app/member-context";

interface Props {
  itemType: ItemType;
  title: string;
  subtitle: string;
  newLabel: string;
  items: Item[];
  categories: Category[];
  /** Machines a spare part can be linked to. Empty for the products page. */
  machines: Item[];
  onHand: Record<string, number>;
  /** Cost and margin are shown only to roles that may see what things cost. */
  showCost: boolean;
  currency: CurrencyCode;
  defaultTaxRate: number;
  locale: string;
}

const SCOPES: CategoryScope[] = ["product", "spare_part", "both"];

function blank(itemType: ItemType, taxRate: number) {
  return {
    sku: "",
    nameAr: "",
    nameTr: "",
    itemType,
    categoryId: null as string | null,
    unit: "piece" as Unit,
    cost: 0,
    price: 0,
    taxRate,
    minStock: 0,
    brand: "",
    model: "",
    barcode: "",
    fitsItemIds: [] as string[],
    notes: "",
    active: true,
    tracksSerial: false,
    warrantyMonths: 0,
  };
}

function blankCategory(itemType: ItemType) {
  return { nameAr: "", nameTr: "", appliesTo: itemType as CategoryScope };
}

export function ItemsClient({
  itemType,
  title,
  subtitle,
  newLabel,
  items,
  categories,
  machines,
  onHand,
  showCost,
  currency,
  defaultTaxRate,
  locale,
}: Props) {
  const t = useT();
  // Courtesy only: the server action refuses on its own.
  const canEdit = useCan("catalog", "limited");
  // Deleting an item and arranging the categories stay with the owner.
  const canManage = useCan("catalog", "edit");
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState(() => blank(itemType, defaultTaxRate));
  const [confirming, setConfirming] = useState<Item | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryForm, setCategoryForm] = useState(() => blankCategory(itemType));
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const money = (n: number) => formatMoney(n, currency, locale);
  const [viewing, setViewing] = useState<Item | null>(null);

  const usable = useMemo(
    () =>
      categories.filter((c) => c.appliesTo === "both" || c.appliesTo === itemType),
    [categories, itemType],
  );

  // Same order as the categories page.
  const orderedCategories = useMemo(() => {
    const shown = new Set(usable.map((c) => c.id));
    return categoryTree(categories)
      .map((n) => n.category)
      .filter((c) => shown.has(c.id));
  }, [usable, categories]);

  const rows = useMemo(
    () =>
      items
        .filter((i) => showInactive || i.active)
        .sort((a, b) => compareNames(localName(a, locale), localName(b, locale), locale)),
    [items, showInactive, locale],
  );

  const known = new Set(orderedCategories.map((c) => c.id));
  const groupOf = (i: Item) => (i.categoryId && known.has(i.categoryId) ? i.categoryId : "");
  const groups: RowGroup[] = [
    ...orderedCategories.map((c) => ({
      key: c.id,
      label: categoryPath(c, categories, locale),
      tone: "neutral" as const,
    })),
    { key: "", label: t("label.uncategorized"), tone: "muted" },
  ];

  const columns: Column<Item>[] = [
    {
      key: "name",
      header: t("label.name"),
      sort: (i) => localName(i, locale),
      search: (i) => `${i.sku} ${i.nameAr} ${i.nameTr} ${i.brand} ${i.model} ${i.barcode}`,
      render: (i) => (
        <span className={i.active ? "" : "text-muted line-through"}>{localName(i, locale)}</span>
      ),
    },
    {
      key: "sku",
      header: t("label.sku"),
      width: "130px",
      phone: "meta",
      sort: (i) => i.sku,
      render: (i) => <Num className="text-muted text-2xs">{i.sku}</Num>,
    },
    itemType === "product"
      ? {
          key: "brand",
          header: t("label.brand"),
          width: "160px",
          tertiary: true,
          sort: (i) => i.brand,
          render: (i) => (
            <span className="text-2xs text-muted">
              {/* The model is usually the name already; do not print it twice. */}
              {[i.brand, localName(i, locale).includes(i.model) ? "" : i.model].filter(Boolean).join(" ") || "—"}
            </span>
          ),
        }
      : {
          key: "fits",
          header: t("label.fitsMachines"),
          width: "200px",
          tertiary: true,
          render: (i) => (
            <span className="block max-w-48 truncate text-2xs text-muted">
              {i.fitsItemIds
                .map((id) => localName(machines.find((m) => m.id === id), locale))
                .join(locale === "ar" ? "، " : ", ") || "—"}
            </span>
          ),
        },
    {
      key: "onHand",
      header: t("label.onHand"),
      align: "end",
      width: "90px",
      phone: "tag",
      sort: (i) => onHand[i.id] ?? 0,
      render: (i) => {
        const qty = onHand[i.id] ?? 0;
        const health = stockHealth(qty, i.minStock);
        return (
          <span className="text-2xs">
            <StockCount health={health}>
              <Num>{formatNumber(qty, locale)}</Num>
            </StockCount>
          </span>
        );
      },
      // Under a price, a bare number needs its name.
      phoneRender: (i) => {
        const qty = onHand[i.id] ?? 0;
        return (
          <span className="text-2xs text-muted">
            <StockCount health={stockHealth(qty, i.minStock)}>
              {t("label.onHand")} <Num>{formatNumber(qty, locale)}</Num>
            </StockCount>
          </span>
        );
      },
    },
    ...(showCost
      ? [
          {
            key: "cost",
            header: t("label.cost"),
            align: "end" as const,
            width: "110px",
            tertiary: true,
            sort: (i: Item) => i.cost,
            render: (i: Item) => <Num className="text-muted">{money(i.cost)}</Num>,
          },
          {
            key: "margin",
            header: t("label.margin"),
            align: "end" as const,
            width: "100px",
            tertiary: true,
            render: (i: Item) => (
              <Num className="text-muted text-2xs">
                {i.price > 0 ? `${(((i.price - i.cost) / i.price) * 100).toFixed(0)}%` : "—"}
              </Num>
            ),
          },
        ]
      : []),
    {
      key: "price",
      header: t("label.price"),
      align: "end",
      width: "120px",
      phone: "value",
      sort: (i) => i.price,
      render: (i) => <Num className="font-semibold">{money(i.price)}</Num>,
    },
  ];

  function openNew() {
    setForm(blank(itemType, defaultTaxRate));
    setEditing(null);
    setError(null);
    setOpen(true);
  }

  function openEdit(item: Item) {
    const { id, createdAt, updatedAt, ...rest } = item;
    void id;
    void createdAt;
    void updatedAt;
    setForm({ ...rest, tracksSerial: rest.tracksSerial ?? false, warrantyMonths: rest.warrantyMonths ?? 0 });
    setEditing(item);
    setError(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await saveItem(editing?.id ?? null, form);
      if (result.ok) {
        setOpen(false);
        toast(t("msg.saved"));
      }
      else setError(t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""));
    });
  }

  function confirmDelete() {
    if (!confirming) return;
    startTransition(async () => {
      const result = await deleteItem(confirming.id);
      if (result.ok) {
        setConfirming(null);
        toast(t("msg.deleted"));
      }
      else setError(t(result.errorKey as MessageKey));
    });
  }

  function moveToCategory(item: Item, categoryId: string) {
    const { id, createdAt, updatedAt, ...rest } = item;
    void createdAt;
    void updatedAt;
    startTransition(async () => {
      const result = await saveItem(id, { ...rest, categoryId: categoryId || null });
      toast(t(result.ok ? "msg.saved" : (result.errorKey as MessageKey)));
    });
  }

  function openNewCategory() {
    setCategoryForm(blankCategory(itemType));
    setCategoryError(null);
    setAddingCategory(true);
  }

  function submitCategory() {
    setCategoryError(null);
    startTransition(async () => {
      const result = await saveCategory(null, {
        nameAr: categoryForm.nameAr,
        nameTr: categoryForm.nameTr,
        parentId: null,
        appliesTo: categoryForm.appliesTo,
        sortOrder: categories.length,
      });
      if (result.ok) {
        setAddingCategory(false);
        toast(t("msg.saved"));
      }
      else
        setCategoryError(
          t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""),
        );
    });
  }

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <PageTabs tabs={STOCK_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        exportName={title} groupHeader={t("label.category")}
        rows={rows}
        columns={columns}
        rowKey={(i) => i.id}
        onRowClick={setViewing}
        selectedKey={viewing?.id}
        groups={groups}
        groupOf={groupOf}
        filtersActive={showInactive}
        filters={
          <>
            <label className="flex items-center gap-2 hit h-9 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="accent-[var(--color-accent)]"
              />
              {t("label.inactive")}
            </label>
            {canManage && (
              <Button size="sm" onClick={openNewCategory}>
                <IconTag />
                {t("page.categories.new")}
              </Button>
            )}
          </>
        }
        action={
          canEdit && (
            <Button variant="primary" onClick={openNew}>
              <IconPlus size={16} />
              {newLabel}
            </Button>
          )
        }
        emptyTitle={t("empty.items")}
      />

      <RecordWindow
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? localName(editing, locale) : newLabel}
        footer={
          <>
            {editing && canManage && (
              <Button
                variant="danger"
                className="me-auto"
                onClick={() => {
                  setError(null);
                  setConfirming(editing);
                }}
                disabled={pending}
              >
                {t("action.delete")}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submit} disabled={pending}>
              {t("action.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {error && (
            <p role="alert" className="text-xs text-danger bg-danger-soft rounded-sm px-4 py-3">
              {error}
            </p>
          )}

          {/* What a sale needs. The rest waits under "more". */}
          <Field label={t("label.name")} required>
            <Input
              autoFocus={!editing}
              value={form.nameAr}
              onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
            />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t("label.sku")} required hint={t("item.skuHint")}>
              <Input dir="ltr" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </Field>
            <Field label={t("label.category")}>
              <Select
                value={form.categoryId ?? ""}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value || null })}
              >
                <option value="">{t("label.none")}</option>
                {orderedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryPath(c, categories, locale)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`${t("item.cost")} (${t(`cur.${currency}`)})`}>
              <NumberInput
                value={form.cost}
                min={0}
                step="0.01"
                onFocus={(e) => e.target.select()}
                onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
              />
            </Field>
            <Field
              label={`${t("item.price")} (${t(`cur.${currency}`)})`}
              hint={
                form.price > 0 && form.cost > 0
                  ? t(form.price >= form.cost ? "item.earns" : "item.loses", {
                      n: money(Math.abs(form.price - form.cost)),
                    })
                  : undefined
              }
            >
              <NumberInput
                value={form.price}
                min={0}
                step="0.01"
                onFocus={(e) => e.target.select()}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              />
            </Field>
            <Field label={t("label.minStock")} hint={t("item.minHint")}>
              <NumberInput
                value={form.minStock}
                min={0}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
              />
            </Field>
            <Field label={t("label.unit")}>
              <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as Unit })}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {t(`unit.${u}` as MessageKey)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {itemType === "spare_part" && (
            <Field
              label={t("label.fitsMachines")}
              className="sm:col-span-2"
              hint={t("label.optional")}
            >
              <div className="border border-line rounded-sm max-h-36 overflow-y-auto divide-y divide-line">
                {machines.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 px-2 h-9 text-xs cursor-pointer hover:bg-sunken"
                  >
                    <input
                      type="checkbox"
                      checked={form.fitsItemIds.includes(m.id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fitsItemIds: e.target.checked
                            ? [...form.fitsItemIds, m.id]
                            : form.fitsItemIds.filter((x) => x !== m.id),
                        })
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    <span className="truncate">{localName(m, locale)}</span>
                    <span className="ms-auto"><Num className="text-2xs text-faint">{m.sku}</Num></span>
                  </label>
                ))}
              </div>
            </Field>
          )}
          {itemType === "product" && (
            <>
              <label className="flex items-start gap-2 text-xs cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.tracksSerial === true}
                  onChange={(e) => setForm({ ...form, tracksSerial: e.target.checked })}
                  className="accent-[var(--color-accent)] mt-0.5"
                />
                <span>
                  {t("serial.track")}
                  <span className="block text-2xs text-muted">{t("serial.trackHint")}</span>
                </span>
              </label>
              {form.tracksSerial === true && (
                <Field label={t("serial.warrantyMonths")}>
                  <NumberInput
                    min={0}
                    step={1}
                    value={form.warrantyMonths ?? 0}
                    onChange={(e) => setForm({ ...form, warrantyMonths: Math.max(0, Math.floor(Number(e.target.value))) })}
                  />
                </Field>
              )}
            </>
          )}
          <details className="group hairline-t pt-3">
            <summary className="flex items-center gap-2 min-h-11 md:min-h-10 text-xs font-semibold cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              {t("item.more")}
              <IconChevronDown size={18} className="text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <Field label={t("label.brand")}>
                <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} dir="ltr" />
              </Field>
              <Field label={t("label.model")}>
                <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} dir="ltr" />
              </Field>
              <Field label={t("label.barcode")}>
                <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} dir="ltr" />
              </Field>
              <Field label={`${t("label.taxRate")} %`}>
                <NumberInput
                  value={form.taxRate}
                  min={0}
                  max={100}
                  step="0.5"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
                />
              </Field>
              <Field label={t("label.nameTr")} className="sm:col-span-2">
                <Input value={form.nameTr} onChange={(e) => setForm({ ...form, nameTr: e.target.value })} dir="ltr" />
              </Field>
              <Field label={t("label.notes")} className="sm:col-span-2">
                <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
              <label className="flex items-start gap-2 text-xs cursor-pointer sm:col-span-2 min-h-11">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="accent-[var(--color-accent)] mt-0.5"
                />
                <span>
                  {t("item.active")}
                  <span className="block text-2xs text-muted">{t("item.activeHint")}</span>
                </span>
              </label>
            </div>
          </details>
        </div>
      </RecordWindow>

      <Modal
        open={addingCategory}
        onClose={() => setAddingCategory(false)}
        title={t("page.categories.new")}
        width="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddingCategory(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submitCategory} disabled={pending}>
              {t("action.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label={t("label.nameAr")} required>
            <Input
              value={categoryForm.nameAr}
              onChange={(e) => setCategoryForm({ ...categoryForm, nameAr: e.target.value })}
              autoFocus
            />
          </Field>
          <Field label={t("label.nameTr")} hint={t("label.optional")}>
            <Input
              value={categoryForm.nameTr}
              onChange={(e) => setCategoryForm({ ...categoryForm, nameTr: e.target.value })}
              dir="ltr"
            />
          </Field>
          <Field label={t("page.categories.scope")}>
            <Select
              value={categoryForm.appliesTo}
              onChange={(e) =>
                setCategoryForm({ ...categoryForm, appliesTo: e.target.value as CategoryScope })
              }
            >
              {SCOPES.map((s) => (
                <option key={s} value={s}>
                  {t(`scope.${s}` as MessageKey)}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {categoryError && <p className="text-2xs text-danger mt-3">{categoryError}</p>}
      </Modal>

      <Confirm
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={confirmDelete}
        title={t("msg.confirmDelete")}
        message={error ?? t("msg.confirmDeleteHint")}
        confirmLabel={t("action.delete")}
        pending={pending}
      />

      <Drawer
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? localName(viewing, locale) : ""}
        meta={viewing?.sku}
        badge={
          viewing && (
            <Badge tone={viewing.active ? "success" : "muted"}>
              {t(viewing.active ? "label.active" : "label.inactive")}
            </Badge>
          )
        }
        footer={
          viewing && canEdit && (
            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                const item = viewing;
                setViewing(null);
                openEdit(item);
              }}
            >
              {t("action.edit")}
            </Button>
          )
        }
      >
        {viewing && (
          <>
            <DrawerSection>
              <DetailRow label={t("label.category")}>
                {categoryPath(
                  categories.find((c) => c.id === viewing.categoryId),
                  categories,
                  locale,
                )}
              </DetailRow>
              {canEdit && (
                <div className="py-2">
                  <Select
                    value=""
                    disabled={pending}
                    onChange={(e) => {
                      moveToCategory(viewing, e.target.value === "none" ? "" : e.target.value);
                      setViewing(null);
                    }}
                    aria-label={t("label.moveCategory")}
                  >
                    <option value="" disabled>
                      {t("label.moveCategory")}
                    </option>
                    <option value="none">{t("label.uncategorized")}</option>
                    {orderedCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {categoryPath(c, categories, locale)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <DetailRow label={t("label.brand")}>{viewing.brand || "—"}</DetailRow>
              <DetailRow label={t("label.model")}>{viewing.model || "—"}</DetailRow>
              <DetailRow label={t("label.barcode")}>
                <Num>{viewing.barcode || "—"}</Num>
              </DetailRow>
              <DetailRow label={t("label.unit")}>
                {t(`unit.${viewing.unit}` as MessageKey)}
              </DetailRow>
            </DrawerSection>

            <DrawerSection title={t("label.onHand")}>
              <DetailRow label={t("label.onHand")}>
                <Num className="font-semibold">
                  {formatNumber(onHand[viewing.id] ?? 0, locale)}
                </Num>
              </DetailRow>
              <DetailRow label={t("label.minStock")}>
                <Num>{formatNumber(viewing.minStock, locale)}</Num>
              </DetailRow>
            </DrawerSection>

            <DrawerSection title={t("label.price")}>
              {showCost && (
                <DetailRow label={t("label.cost")}>
                  <Num>{money(viewing.cost)}</Num>
                </DetailRow>
              )}
              {viewing.itemType === "product" && (
                <DetailRow label={t("label.price")}>
                  <Num className="font-semibold">{money(viewing.price)}</Num>
                </DetailRow>
              )}
              <DetailRow label={t("label.taxRate")}>
                <Num>{formatNumber(viewing.taxRate, locale, 0)}%</Num>
              </DetailRow>
            </DrawerSection>

            {/* A part is found by the machine it fits, not by its own name. */}
            {viewing.itemType === "spare_part" && viewing.fitsItemIds.length > 0 && (
              <DrawerSection title={t("label.fitsMachines")}>
                <p className="text-2xs text-muted leading-relaxed py-2">
                  {viewing.fitsItemIds
                    .map((id) => localName(machines.find((m) => m.id === id), locale))
                    .join(" · ")}
                </p>
              </DrawerSection>
            )}

            {viewing.notes && (
              <DrawerSection title={t("label.notes")}>
                <p className="text-2xs text-muted leading-relaxed py-2">{viewing.notes}</p>
              </DrawerSection>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
