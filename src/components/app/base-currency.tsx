"use client";

import { useState } from "react";
import type { CurrencyCode } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import { updateSettings } from "@/app/actions/admin";
import { FormError, useSave } from "@/components/app/money-windows";
import { Button, Select } from "@/components/ui/primitives";

const ALL: CurrencyCode[] = ["USD", "SYP", "TRY", "EUR", "SAR", "AED"];

/** The currency every total is worked out in. Fixed once there are amounts in it. */
export function BaseCurrency({ code, locked }: { code: CurrencyCode; locked: boolean }) {
  const t = useT();
  const [next, setNext] = useState(code);
  const { pending, error, run } = useSave(() => {});

  if (locked) {
    return (
      <p className="text-xs">
        <span className="font-semibold">{t(`cur.${code}`)}</span>
        <span className="block text-2xs text-muted mt-1">{t("settings.baseLocked")}</span>
      </p>
    );
  }
  return (
    <div>
      <div className="flex gap-2 max-w-sm">
        <Select aria-label={t("label.baseCurrency")} value={next} onChange={(e) => setNext(e.target.value as CurrencyCode)}>
          {ALL.map((c) => (
            <option key={c} value={c}>
              {t(`cur.${c}`)}
            </option>
          ))}
        </Select>
        <Button
          variant="primary"
          disabled={pending || next === code}
          // The old rates were against the old currency.
          onClick={() => run(() => updateSettings({ baseCurrency: next, currencies: [{ code: next, rate: 1 }] }))}
        >
          {t("action.save")}
        </Button>
      </div>
      <FormError>{error}</FormError>
    </div>
  );
}
