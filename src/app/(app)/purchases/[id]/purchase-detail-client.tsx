"use client";

import { useTransition, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Item, PurchaseOrder, Settings, Supplier, Warehouse } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { localName, PURCHASE_TONE, purchaseKey } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { placeOrder, receiveOrder, cancelOrder, deleteOrder } from "@/app/actions/purchasing";
import { today, formatDate } from "@/lib/dates";
import { DetailRow, PageHeader } from "@/components/ui/page";
import { Badge, Card, CardHeader, Num, NumberInput, Button, LinkButton } from "@/components/ui/primitives";
import { Confirm, Modal } from "@/components/ui/modal";
import { round2 } from "@/lib/money";
import { PrintButton } from "@/components/app/print-button";
import { DownloadPdfButton } from "@/components/app/download-pdf";
import { useToast } from "@/components/ui/toast";
import { DocumentLines } from "@/components/app/document-lines";
import { useMoneyWindows } from "@/components/app/money-windows";
import type { MoneyForms } from "@/lib/money-forms";
import { IconMoneyOut } from "@/components/ui/icons";
import { useCan } from "@/components/app/member-context";
import { RecordHistory } from "@/components/app/record-history";

export function PurchaseDetailClient({
  receipts,
  order,
  job,
  supplier,
  warehouse,
  items,
  settings,
  locale,
  owed,
  forms,
}: {
  /** Quantity booked in per delivery day, from the stock ledger. */
  receipts: { date: string; qty: number }[];
  order: PurchaseOrder;
  /** The service job this order was drafted for, when it was. */
  job: { id: string; number: string } | null;
  supplier: Supplier;
  warehouse: Warehouse;
  items: Item[];
  settings: Settings;
  locale: string;
  /** What we owe this supplier over all orders; null for people who may not see it. */
  owed: number | null;
  forms: MoneyForms;
}) {
  const t = useT();
  const canEdit = useCan("purchasing", "edit");
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  // Fixed at today: a receipt is recorded when the goods arrive.
  const [receiveDate] = useState(today());
  const remainingOf = (line: PurchaseOrder["lines"][number]) =>
    Math.max(round2(line.qty - (line.receivedQty ?? 0)), 0);
  // What this delivery brings, per line; opens pre-filled with everything outstanding.
  const [arriving, setArriving] = useState<Record<string, string>>({});
  function openReceive() {
    setArriving(Object.fromEntries(order.lines.map((l) => [l.id, String(remainingOf(l))])));
    setReceiveOpen(true);
  }

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const canPay = useCan("finance", "edit");
  const { openPayment, windows } = useMoneyWindows(forms);
  const pay = () =>
    openPayment(null, { direction: "out", partyType: "supplier", partyId: supplier.id, currency: order.currency, fxRate: order.fxRate });

  const canReceive = canEdit && (order.status === "draft" || order.status === "ordered" || order.status === "partial");
  const canCancel =
    canEdit && order.status !== "received" && order.status !== "partial" && order.status !== "cancelled";

  const canDelete = canEdit && order.status === "draft";

  // Every outcome closes the dialog; a failure is shown under the header
  // rather than swallowed, which is what this page used to do.
  function run(
    action: () => Promise<{ ok: boolean; errorKey?: string; detail?: string }>,
    onOk: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      setReceiveOpen(false);
      setCancelOpen(false);
      setDeleteOpen(false);
      if (result.ok) onOk();
      else setError(t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""));
    });
  }

  const handleReceive = () => {
    const quantities = Object.fromEntries(
      order.lines.map((l) => [l.id, Number(arriving[l.id] ?? 0) || 0]),
    );
    setError(null);
    startTransition(async () => {
      const result = await receiveOrder(order.id, receiveDate, quantities);
      if (result.ok) {
        setReceiveOpen(false);
        toast(t(result.data === "received" ? "msg.received" : "msg.receivedPartial"));
        router.refresh();
      } else {
        // Stay open: the quantities are still on screen to correct.
        setError(t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""));
      }
    });
  };
  const handleCancel = () =>
    run(() => cancelOrder(order.id), () => toast(t("msg.cancelled")));
  const handleDelete = () =>
    run(() => deleteOrder(order.id), () => {
      toast(t("msg.deleted"));
      router.push("/purchases");
    });

  const showReceived = order.status === "partial" || order.status === "received";

  return (
    <>
      <PageHeader
        title={order.number}
        back={{ href: "/purchases", label: t("nav.purchasing") }}
        subtitle={`${supplier.name} · ${formatDate(order.date, locale)}`}
        badge={<Badge tone={PURCHASE_TONE[order.status]}>{t(purchaseKey(order.status))}</Badge>}
        actions={
          <>
            <PrintButton kind="purchase" id={order.id} />
            <DownloadPdfButton kind="purchases" id={order.id} />
            {canDelete && (
              <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={pending}>
                {t("action.delete")}
              </Button>
            )}
            {canCancel && !canDelete && (
              <Button variant="danger" onClick={() => setCancelOpen(true)} disabled={pending}>
                {t("action.cancelOrder")}
              </Button>
            )}
            {canEdit && (order.status === "draft" || order.status === "ordered") && (
              <LinkButton href={`/purchases/${order.id}/edit`}>{t("action.edit")}</LinkButton>
            )}
            {canEdit && order.status === "draft" && (
              <Button variant="primary" onClick={() => run(() => placeOrder(order.id), () => toast(t("purchase.placed")))} disabled={pending}>
                {t("purchase.place")}
              </Button>
            )}
            {canReceive && (
              <Button variant={order.status === "draft" ? "default" : "primary"} onClick={openReceive} disabled={pending}>
                {t("action.receive")}
              </Button>
            )}
          </>
        }
      />

      {error && (
        <p className="text-2xs text-danger border border-danger-soft bg-danger-soft rounded-sm p-2 mb-4 no-print">
          {error}
        </p>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
        <Card>
          <CardHeader title={t("label.lines")} />
          <DocumentLines
            doc={order}
            names={order.lines.map((l) => {
              const item = l.itemId ? itemById.get(l.itemId) : undefined;
              return { name: l.description || localName(item, locale), sku: item?.sku ?? "" };
            })}
            base={settings.baseCurrency}
            received={showReceived}
          />
        </Card>

        <div className="grid gap-4">
          {owed !== null && (
            <Card>
              <CardHeader title={t("purchase.account")} />
              <div className="px-4 pb-4 pt-1">
                <DetailRow label={t(owed < 0 ? "purchase.advance" : "purchase.weOweThem")}>
                  <Num className={owed > 0.005 ? "font-semibold text-danger" : "font-semibold"}>
                    {formatMoney(Math.abs(owed), settings.baseCurrency, locale)}
                  </Num>
                </DetailRow>
                {canPay && order.status !== "cancelled" && (
                  <Button className="w-full mt-2" onClick={pay}>
                    <IconMoneyOut size={18} />
                    {t("purchase.pay")}
                  </Button>
                )}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title={t("label.details")} />
            <div className="px-4 py-1 divide-y divide-line">
              <DetailRow label={t("label.supplier")}>
                <Link href={`/suppliers/${supplier.id}`} className="hover:text-accent max-md:min-h-11 inline-flex items-center">
                  <bdi>{supplier.name}</bdi>
                </Link>
              </DetailRow>
              <DetailRow label={t("label.warehouse")}>{localName(warehouse, locale)}</DetailRow>
              <DetailRow label={t("label.date")}>
                <Num>{formatDate(order.date, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.expectedDate")}>
                <Num>{formatDate(order.expectedDate, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.currency")}>{t(`cur.${order.currency}`)}</DetailRow>
              {job && (
                <DetailRow label={t("service.linkedJob")}>
                  <Link href={`/service/${job.id}`} className="text-accent hover:underline max-md:min-h-11 inline-flex items-center">
                    <Num>{job.number}</Num>
                  </Link>
                </DetailRow>
              )}
            </div>
          </Card>

          {receipts.length > 0 && (
            <Card>
              <CardHeader title={t("purchase.receipts")} />
              <div className="px-4 py-1 divide-y divide-line">
                {receipts.map((r) => (
                  <DetailRow key={r.date} label={formatDate(r.date, locale)}>
                    <Num>{r.qty}</Num>
                  </DetailRow>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {windows}

      <RecordHistory collection="purchaseOrders" id={order.id} area="purchasing" />

      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title={t("purchase.receiveTitle")}
        description={t("purchase.receiveHint")}
        width="lg"
        footer={
          <>
            <Button onClick={() => setReceiveOpen(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={handleReceive} disabled={pending}>
              {t("action.receive")}
            </Button>
          </>
        }
      >
        {error && (
          <p className="text-2xs text-danger border border-danger-soft bg-danger-soft rounded-sm p-2 mb-3">
            {error}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="hairline-b text-2xs text-muted">
                <th className="h-9 px-2 text-start font-medium">{t("label.name")}</th>
                <th className="h-9 px-2 text-end font-medium">{t("purchase.ordered")}</th>
                <th className="h-9 px-2 text-end font-medium">{t("purchase.remaining")}</th>
                <th className="h-9 px-2 text-end font-medium w-28">{t("purchase.receiveNow")}</th>
              </tr>
            </thead>
            <tbody>
              {order.lines.map((line) => {
                const item = line.itemId ? itemById.get(line.itemId) : null;
                const remaining = remainingOf(line);
                return (
                  <tr key={line.id} className="hairline-b last:border-b-0">
                    <td className="h-11 px-2">{item ? localName(item, locale) : line.description || "—"}</td>
                    <td className="h-11 px-2 text-end"><Num>{line.qty}</Num></td>
                    <td className="h-11 px-2 text-end"><Num>{remaining}</Num></td>
                    <td className="h-11 px-2">
                      <NumberInput
                        min={0}
                        max={remaining}
                        step="any"
                        disabled={remaining === 0}
                        value={arriving[line.id] ?? ""}
                        onChange={(e) => setArriving({ ...arriving, [line.id]: e.target.value })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Modal>

      <Confirm
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        title={t("action.cancelOrder")}
        message={t("msg.confirmCancelOrder")}
        confirmLabel={t("action.cancelOrder")}
        tone="danger"
        pending={pending}
      />

      <Confirm
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title={t("action.delete")}
        message={t("msg.confirmDeleteHint")}
        confirmLabel={t("action.delete")}
        tone="danger"
        pending={pending}
      />
    </>
  );
}
