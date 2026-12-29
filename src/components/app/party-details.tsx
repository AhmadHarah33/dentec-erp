"use client";

import { useRef } from "react";
import type { BillingRegion, CurrencyCode, Party, PartyKind, SyriaTaxProfile, TurkeyTaxProfile } from "@/lib/data/types";
import { BILLING_REGIONS } from "@/lib/data/types";
import { blankSyriaProfile, blankTurkeyProfile, isValidTurkishTaxId, resolveRegion } from "@/lib/billing/region";
import type { MessageKey } from "@/lib/i18n";
import { PARTY_KINDS } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/lib/i18n/context";
import { InlineNumber, InlineText } from "@/components/ui/inline-edit";
import { Picker } from "@/components/ui/picker";
import { Badge, Num } from "@/components/ui/primitives";
import { EDITABLE, Property, TextSection, VALUE } from "@/components/app/record-fields";
import {
  IconBank,
  IconCard,
  IconChevronDown,
  IconDocument,
  IconGlobe,
  IconHash,
  IconId,
  IconMail,
  IconMapPin,
  IconPhone,
  IconReceipt,
  IconShieldCheck,
  IconTags,
  IconUser,
} from "@/components/ui/icons";

export type PartyFields = Omit<Party, "id" | "createdAt" | "updatedAt">;

type IconType = typeof IconHash;

const TURKEY: { key: Exclude<keyof TurkeyTaxProfile, "eInvoiceUser" | "taxIdKind">; label: MessageKey; icon: IconType }[] = [
  { key: "taxId", label: "billing.taxId", icon: IconHash },
  { key: "taxOffice", label: "billing.taxOffice", icon: IconBank },
  { key: "tradeRegistryNo", label: "billing.tradeRegistry", icon: IconId },
  { key: "mersisNo", label: "billing.mersis", icon: IconId },
  { key: "gibAlias", label: "billing.gibAlias", icon: IconMail },
];

const SYRIA: { key: keyof SyriaTaxProfile; label: MessageKey; icon: IconType }[] = [
  { key: "commercialRegisterNo", label: "billing.commercialRegister", icon: IconId },
  { key: "importLicenseNo", label: "billing.importLicense", icon: IconDocument },
  { key: "customsOffice", label: "billing.customsOffice", icon: IconMapPin },
  { key: "exemptionNote", label: "billing.exemptionNote", icon: IconReceipt },
];

/**
 * A customer or supplier, opened. The same content serves a new one and an
 * existing one: the name, how to reach them, and the official details folded
 * away until an invoice needs them. Every value is edited where it stands.
 */
export function PartyDetails({
  which,
  party,
  money: account,
  similar,
  currency,
  canEdit,
  draft = false,
  onPatch,
}: {
  which: "customers" | "suppliers";
  party: PartyFields;
  /** What is owed and over how many documents. Absent while it is new. */
  money?: { balance: number; documents: number };
  /** Somebody already recorded under nearly this name. */
  similar?: string;
  currency: CurrencyCode;
  canEdit: boolean;
  /** Not saved yet: every keystroke is reported, so the button knows. */
  draft?: boolean;
  onPatch: (patch: Partial<PartyFields>) => void;
}) {
  const { t, locale } = useLocale();
  const isCustomer = which === "customers";
  const off = !canEdit;
  const region = resolveRegion(party);
  const turkey = party.turkey ?? blankTurkeyProfile();
  const syria = party.syria ?? blankSyriaProfile();
  // Two billing fields can be saved before the first save has come back; each
  // must build on the other, not on the copy this render was given.
  const latest = useRef({ turkey, syria });
  latest.current = { turkey, syria };
  const setTurkey = (patch: Partial<TurkeyTaxProfile>) => {
    latest.current.turkey = { ...latest.current.turkey, ...patch };
    onPatch({ turkey: latest.current.turkey });
  };
  const setSyria = (patch: Partial<SyriaTaxProfile>) => {
    latest.current.syria = { ...latest.current.syria, ...patch };
    onPatch({ syria: latest.current.syria });
  };

  const badTaxId = Boolean(turkey.taxId.trim()) && !isValidTurkishTaxId(turkey.taxIdKind, turkey.taxId);
  const over = account && party.creditLimit > 0 && account.balance > party.creditLimit;

  const line = (
    label: MessageKey,
    icon: IconType,
    value: string,
    onSave: (next: string) => void,
    more: { ltr?: boolean; inputMode?: "tel" | "email" | "numeric" } = {},
  ) => (
    <Property key={label} icon={icon} label={t(label)}>
      <div className="px-2">
        <InlineText
          value={value}
          onSave={onSave}
          label={t(label)}
          placeholder={t("job.empty")}
          disabled={off}
          singleLine
          live={draft}
          className="text-sm md:text-xs min-h-11 md:min-h-9 py-2.5 md:py-1.5"
          {...more}
        />
      </div>
    </Property>
  );

  return (
    <div>
      <InlineText
        value={party.name}
        onSave={(name) => onPatch({ name })}
        label={t("label.name")}
        placeholder={t(`party.namePlaceholder.${which}`)}
        required
        singleLine
        disabled={off}
        autoFocus={draft}
        live={draft}
        className="text-2xl font-bold leading-snug"
      />

      {similar && (
        <p role="status" className="mt-1 text-2xs text-warn">
          {t("party.similar", { name: similar })}
        </p>
      )}

      {account && (
        <p className="mt-1 mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {Math.abs(account.balance) > 0.005 ? (
            <>
              {t(isCustomer ? "party.owesUs" : "party.weOwe")}
              <Num className="font-semibold text-ink">{formatMoney(account.balance, currency, locale)}</Num>
            </>
          ) : (
            t("party.settled")
          )}
          {over && <Badge tone="danger">{t("party.overLimit")}</Badge>}
          {!party.active && <Badge tone="muted">{t("label.inactive")}</Badge>}
        </p>
      )}

      <dl className="mt-3 grid gap-y-0.5 sm:grid-cols-2 sm:gap-x-8">
        <Property icon={IconTags} label={t("label.type")}>
          <Picker
            label={t("label.type")}
            value={party.kind}
            onChange={(kind) => onPatch({ kind: kind as PartyKind })}
            disabled={off}
            className={off ? VALUE : EDITABLE}
            options={PARTY_KINDS.map((k) => ({ value: k, label: t(`kind.${k}` as MessageKey) }))}
          >
            <Badge tone="accent">{t(`kind.${party.kind}` as MessageKey)}</Badge>
          </Picker>
        </Property>
        {line("label.phone", IconPhone, party.phone, (phone) => onPatch({ phone }), { ltr: true, inputMode: "tel" })}
        {line("label.contactPerson", IconUser, party.contactPerson, (contactPerson) => onPatch({ contactPerson }))}
        {line("label.email", IconMail, party.email, (email) => onPatch({ email }), { ltr: true, inputMode: "email" })}
        {line("label.city", IconMapPin, party.city, (city) => onPatch({ city }))}
        {line("label.address", IconMapPin, party.address, (address) => onPatch({ address }))}
      </dl>

      <details className="group mt-5 pt-3 hairline-t">
        <summary className="flex items-center gap-1.5 min-h-11 md:min-h-9 -mx-2 px-2 rounded-sm text-sm font-semibold cursor-pointer list-none hover:bg-sunken transition-colors [&::-webkit-details-marker]:hidden">
          <IconChevronDown
            size={16}
            className="shrink-0 text-muted transition-transform -rotate-90 rtl:rotate-90 group-open:rotate-0 rtl:group-open:rotate-0"
          />
          {t("party.billing")}
        </summary>
        <dl className="mt-1 grid gap-y-0.5 sm:grid-cols-2 sm:gap-x-8">
          {line("label.code", IconHash, party.code, (code) => onPatch({ code }), { ltr: true })}
          <Property icon={IconCard} label={t("label.creditLimit")}>
            {off ? (
              <span className={VALUE}>
                {party.creditLimit > 0 ? <Num>{formatMoney(party.creditLimit, currency, locale)}</Num> : t("party.noLimit")}
              </span>
            ) : (
              <InlineNumber
                value={party.creditLimit || null}
                onSave={(creditLimit) => onPatch({ creditLimit })}
                onClear={() => onPatch({ creditLimit: 0 })}
                placeholder={t("party.noLimit")}
                label={`${t("label.creditLimit")} (${currency})`}
                className="w-full max-w-36 rtl:text-end"
              />
            )}
          </Property>
          {line("label.taxNumber", IconReceipt, party.taxNumber, (taxNumber) => onPatch({ taxNumber }), { ltr: true })}
          {isCustomer && (
            <Property icon={IconGlobe} label={t("billing.region")}>
              <Picker
                label={t("billing.region")}
                value={region}
                onChange={(r) => onPatch({ billingRegion: r as BillingRegion })}
                disabled={off}
                className={off ? VALUE : EDITABLE}
                options={BILLING_REGIONS.map((r) => ({ value: r, label: t(`billing.region.${r}` as MessageKey) }))}
              >
                {t(`billing.region.${region}` as MessageKey)}
              </Picker>
            </Property>
          )}
          {isCustomer && region === "TR" && (
            <>
              <Property icon={IconId} label={t("billing.taxIdKind")}>
                <Picker
                  label={t("billing.taxIdKind")}
                  value={turkey.taxIdKind}
                  onChange={(k) => setTurkey({ taxIdKind: k as TurkeyTaxProfile["taxIdKind"] })}
                  disabled={off}
                  className={off ? VALUE : EDITABLE}
                  options={(["vkn", "tckn"] as const).map((k) => ({ value: k, label: t(`billing.${k}`) }))}
                >
                  {t(`billing.${turkey.taxIdKind}`)}
                </Picker>
              </Property>
              {TURKEY.map((f) =>
                line(
                  f.label,
                  f.icon,
                  turkey[f.key],
                  // Digits only: pasted numbers arrive with spaces.
                  (v) => setTurkey({ [f.key]: f.key === "taxId" ? v.replace(/\D/g, "") : v }),
                  { ltr: f.key !== "taxOffice", inputMode: f.key === "taxId" ? "numeric" : undefined },
                ),
              )}
              <Property icon={IconShieldCheck} label={t("billing.eInvoiceUser")}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={turkey.eInvoiceUser}
                  aria-label={t("billing.eInvoiceUser")}
                  title={t("billing.eInvoiceUserHint")}
                  disabled={off}
                  onClick={() => setTurkey({ eInvoiceUser: !turkey.eInvoiceUser })}
                  className={off ? VALUE : EDITABLE}
                >
                  <Badge tone={turkey.eInvoiceUser ? "success" : "neutral"}>
                    {t(turkey.eInvoiceUser ? "job.yes" : "job.no")}
                  </Badge>
                </button>
              </Property>
            </>
          )}
          {isCustomer &&
            region === "SY" &&
            SYRIA.map((f) => line(f.label, f.icon, syria[f.key], (v) => setSyria({ [f.key]: v })))}
          {!draft && (
            <Property icon={IconShieldCheck} label={t("label.active")}>
              <button
                type="button"
                role="switch"
                aria-checked={party.active}
                aria-label={t("label.active")}
                disabled={off}
                onClick={() => onPatch({ active: !party.active })}
                className={off ? VALUE : EDITABLE}
              >
                <Badge tone={party.active ? "success" : "neutral"}>{t(party.active ? "job.yes" : "job.no")}</Badge>
              </button>
            </Property>
          )}
        </dl>
        {isCustomer && region === "TR" && badTaxId && (
          <p role="status" className="mt-1 text-2xs text-warn">
            {t("party.badTaxId")}
          </p>
        )}
      </details>

      <TextSection
        id="notes"
        title={t("label.notes")}
        value={party.notes}
        placeholder={t("party.note")}
        disabled={off}
        live={draft}
        onSave={(notes) => onPatch({ notes })}
      />
    </div>
  );
}
