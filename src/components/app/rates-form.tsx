"use client";

import { useState } from "react";
import type { CurrencyCode } from "@/lib/data/types";
import { saveRates } from "@/app/actions/cash";
import { useLocale } from "@/lib/i18n/context";
import { rateFromShown, shownRate } from "@/lib/money";
import { useCan } from "@/components/app/member-context";
import { FormError, useSave } from "@/components/app/money-windows";
import { IconClose, IconPlus } from "@/components/ui/icons";
import { Picker } from "@/components/ui/picker";
import { Button, Num, NumberInput } from "@/components/ui/primitives";

const ALL: CurrencyCode[] = ["SYP", "USD", "TRY", "EUR", "SAR", "AED"];

/** Today's rates, one line each, written the way they are said: a dollar is so many pounds. */
export function RatesForm({
  currencies,
  used,
}: {
  currencies: { code: CurrencyCode; rate: number }[];
  used: CurrencyCode[];
}) {
  const { t } = useLocale();
  const canEdit = useCan("finance", "edit");
  const base = currencies[0].code;
  const read = () =>
    currencies.slice(1).map((c) => ({ code: c.code, shown: String(shownRate(c.code, base, c.rate).value) }));
  const [rows, setRows] = useState(read);
  const { pending, error, setError, run } = useSave(() => {});
  const changed = JSON.stringify(rows) !== JSON.stringify(read());
  const left = ALL.filter((c) => c !== base && !rows.some((r) => r.code === c));

  function save() {
    if (rows.some((r) => !(Number(r.shown) > 0))) return setError(t("rates.enter"));
    run(() =>
      saveRates([
        { code: base, rate: 1 },
        ...rows.map((r) => ({
          code: r.code,
          // An untouched line keeps its stored rate to the last digit.
          rate:
            read().find((x) => x.code === r.code)?.shown === r.shown
              ? currencies.find((c) => c.code === r.code)!.rate
              : rateFromShown(Number(r.shown), shownRate(r.code, base, 1).turned),
        })),
      ]),
    );
  }

  return (
    <div className="max-w-2xl">
      <ul>
        {rows.map((r) => {
          const side = shownRate(r.code, base, 1);
          return (
            <li key={r.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 hairline-b">
              <span className="w-44 text-sm font-medium">{t(`cur.${r.code}`)}</span>
              <span className="flex items-center gap-2 text-xs text-muted">
                <Num>1</Num> {t(`cur.${side.one}`)} =
              </span>
              <NumberInput
                value={r.shown}
                step="any"
                min={0}
                disabled={!canEdit}
                aria-label={`${t("label.fxRate")} ${t(`cur.${r.code}`)}`}
                onChange={(e) => setRows(rows.map((x) => (x.code === r.code ? { ...x, shown: e.target.value } : x)))}
                className="w-36 text-sm font-semibold"
              />
              <span className="text-xs text-muted">{t(`cur.${side.other}`)}</span>
              {canEdit && !used.includes(r.code) && (
                <button
                  type="button"
                  onClick={() => setRows(rows.filter((x) => x.code !== r.code))}
                  aria-label={`${t("action.delete")} ${t(`cur.${r.code}`)}`}
                  className="ms-auto grid place-items-center size-11 md:size-9 rounded-sm text-muted hover:text-danger hover:bg-sunken"
                >
                  <IconClose size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length === 0 && <p className="text-xs text-muted py-4">{t("rates.none")}</p>}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 mt-5">
          <Button variant="primary" onClick={save} disabled={pending || !changed}>
            {t("rates.save")}
          </Button>
          {left.length > 0 && (
            <Picker
              label={t("rates.add")}
              options={left.map((c) => ({ value: c, label: t(`cur.${c}`) }))}
              onChange={(c) => setRows([...rows, { code: c as CurrencyCode, shown: "" }])}
              className="inline-flex items-center gap-2 h-11 md:h-10 px-4 rounded-btn border border-line-strong/70 bg-surface shadow-card text-xs font-semibold hover:bg-sunken"
            >
              <IconPlus size={18} />
              {t("rates.add")}
            </Picker>
          )}
        </div>
      )}
      <div className="mt-4">
        <FormError>{error}</FormError>
      </div>
      <p className="text-2xs text-muted mt-4 max-w-prose">{t("rates.hint")}</p>
    </div>
  );
}
