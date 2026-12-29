"use client";

import { useState } from "react";
import type { CurrencyCode } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import { rateFromShown, shownRate } from "@/lib/money";
import { Field, NumberInput } from "@/components/ui/primitives";

/**
 * An exchange rate, typed the way people say it: "a dollar is 157 pounds",
 * never "a pound is 0.0064 dollars". What is stored is always what one unit is
 * worth in the main currency; only the typing turns round.
 */
export function RateField({
  code,
  base,
  rate,
  onChange,
  disabled,
}: {
  code: CurrencyCode;
  base: CurrencyCode;
  rate: number;
  onChange: (rate: number) => void;
  disabled?: boolean;
}) {
  const t = useT();
  const shown = shownRate(code, base, rate);
  // What is being typed, so "157." does not lose its point on the way.
  const [draft, setDraft] = useState<{ code: string; text: string } | null>(null);
  const text = draft?.code === code ? draft.text : String(shown.value || "");
  return (
    <Field label={t("label.fxRate")} hint={`1 ${shown.one} = ${shown.value} ${shown.other}`}>
      <NumberInput
        value={text}
        step="any"
        min={0}
        disabled={disabled}
        onChange={(e) => {
          setDraft({ code, text: e.target.value });
          onChange(rateFromShown(Number(e.target.value), shown.turned));
        }}
        onBlur={() => setDraft(null)}
      />
    </Field>
  );
}
