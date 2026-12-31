"use client";

import { useState, useTransition } from "react";
import type { CurrencyCode, Warehouse } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { localName } from "@/lib/labels";
import { formatMoney, formatNumber } from "@/lib/money";
import { deleteWarehouse, saveWarehouse } from "@/app/actions/stock";
import { SettingsSection } from "@/components/app/settings-nav";
import { Button, Field, Input, Num } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { Modal, Confirm } from "@/components/ui/modal";
import { IconPlus, IconTrash } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";

export interface WarehouseRow {
  warehouse: Warehouse;
  lines: number;
  units: number;
  value: number;
}

const BLANK = {
  nameAr: "",
  nameTr: "",
  location: "",
  isDefault: false,
  active: true,
};

export function WarehousesClient({
  rows,
  currency,
  locale,
}: {
  rows: WarehouseRow[];
  currency: CurrencyCode;
  locale: string;
}) {
  const t = useT();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [form, setForm] = useState(BLANK);
  const [confirming, setConfirming] = useState<Warehouse | null>(null);
  const [error, setError] = useState<string | null>(null);

  function openNew() {
    setForm({ ...BLANK, isDefault: rows.length === 0 });
    setEditing(null);
    setError(null);
    setOpen(true);
  }

  function openEdit(w: Warehouse) {
    setForm({
      nameAr: w.nameAr,
      nameTr: w.nameTr,
      location: w.location,
      isDefault: w.isDefault,
      active: w.active,
    });
    setEditing(w);
    setError(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await saveWarehouse(editing?.id ?? null, form);
      if (result.ok) {
        setOpen(false);
        toast(t("msg.saved"));
      }
      else setError(t(result.errorKey as MessageKey));
    });
  }

  function confirmDelete() {
    if (!confirming) return;
    startTransition(async () => {
      const result = await deleteWarehouse(confirming.id);
      if (result.ok) {
        setConfirming(null);
        setOpen(false);
        toast(t("msg.deleted"));
      }
      else setError(t(result.errorKey as MessageKey) + " — " + (result.detail ?? ""));
    });
  }

  const columns: Column<WarehouseRow>[] = [
    {
      key: "name",
      header: t("label.name"),
      sort: (r) => localName(r.warehouse, locale),
      render: (r) => (
        <span className={r.warehouse.active ? undefined : "text-muted"}>
          {localName(r.warehouse, locale)}
          {(r.warehouse.isDefault || !r.warehouse.active) && (
            <span className="text-2xs font-normal text-muted">
              {" "}
              ({t(r.warehouse.active ? "page.warehouses.default" : "label.inactive")})
            </span>
          )}
        </span>
      ),
    },
    {
      key: "location",
      header: t("label.location"),
      width: "150px",
      phone: "meta",
      render: (r) => <span className="text-2xs text-muted"><bdi>{r.warehouse.location || "—"}</bdi></span>,
      phoneRender: (r) => r.warehouse.location && <bdi>{r.warehouse.location}</bdi>,
    },
    {
      key: "lines",
      header: t("page.warehouses.itemsHeld"),
      width: "90px",
      align: "end",
      phone: "meta",
      sort: (r) => r.lines,
      render: (r) => <Num>{formatNumber(r.lines, locale, 0)}</Num>,
      phoneRender: (r) => (
        <>
          {t("page.warehouses.itemsHeld")}: <Num>{formatNumber(r.lines, locale, 0)}</Num>
        </>
      ),
    },
    {
      key: "units",
      header: t("label.quantity"),
      width: "90px",
      align: "end",
      phone: "meta",
      sort: (r) => r.units,
      render: (r) => <Num>{formatNumber(r.units, locale, 0)}</Num>,
      phoneRender: (r) => (
        <>
          {t("label.quantity")}: <Num>{formatNumber(r.units, locale, 0)}</Num>
        </>
      ),
    },
    {
      key: "value",
      header: t("label.value"),
      width: "130px",
      align: "end",
      phone: "value",
      sort: (r) => r.value,
      render: (r) => <Num className="font-semibold">{formatMoney(r.value, currency, locale)}</Num>,
    },
  ];

  return (
    <>
      <SettingsSection
        title={t("page.warehouses.title")}
        hint={t("page.warehouses.subtitle")}
        action={
          <Button variant="primary" onClick={openNew}>
            <IconPlus size={16} />
            {t("page.warehouses.new")}
          </Button>
        }
      >
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.warehouse.id}
          onRowClick={(r) => openEdit(r.warehouse)}
          searchable={false}
          emptyTitle={t("empty.none")}
        />
      </SettingsSection>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? t("action.edit") : t("page.warehouses.new")}
        footer={
          <>
            {editing && (
              <Button
                variant="danger"
                className="me-auto"
                disabled={pending}
                onClick={() => {
                  setError(null);
                  setConfirming(editing);
                }}
              >
                <IconTrash />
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("label.nameAr")} required>
            <Input
              value={form.nameAr}
              onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
              autoFocus
            />
          </Field>
          <Field label={t("label.nameTr")} hint={t("label.optional")}>
            <Input
              value={form.nameTr}
              onChange={(e) => setForm({ ...form, nameTr: e.target.value })}
              dir="ltr"
            />
          </Field>
          <Field label={t("label.location")} className="sm:col-span-2">
            <Input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="accent-[var(--color-accent)]"
            />
            {t("page.warehouses.default")}
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="accent-[var(--color-accent)]"
            />
            {t("label.active")}
          </label>
        </div>
        {error && <p className="text-2xs text-danger mt-3">{error}</p>}
      </Modal>

      <Confirm
        open={confirming !== null}
        onClose={() => {
          setConfirming(null);
          setError(null);
        }}
        onConfirm={confirmDelete}
        title={t("msg.confirmDelete")}
        message={error ?? t("msg.confirmDeleteHint")}
        confirmLabel={t("action.delete")}
        pending={pending}
      />
    </>
  );
}
