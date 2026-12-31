"use client";

import { useState } from "react";
import type { Settings } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/context";
import { updateSettings } from "@/app/actions/admin";
import { FormError, useSave } from "@/components/app/money-windows";
import { Button, Field, Input, NumberInput, Textarea } from "@/components/ui/primitives";

type TextKey = {
  [K in keyof Settings]-?: Exclude<Settings[K], undefined> extends string | number ? K : never;
}[keyof Settings];

export interface SettingField {
  key: TextKey;
  label: MessageKey;
  hint?: MessageKey;
  kind?: "text" | "number" | "long" | "prefix";
  /** Written left to right whatever the language: a code, a phone number. */
  ltr?: boolean;
  wide?: boolean;
  required?: boolean;
}

/** A value with no Arabic in it reads from its own start, so a long address is not cut at the front. */
const isLatin = (v: string) => /[a-z]/i.test(v) && !/[\u0600-\u06ff]/.test(v);

/**
 * Part of the settings as a form. It sends only what was changed, so two
 * people on two parts never write over each other.
 */
export function SettingsForm({ settings, fields }: { settings: Settings; fields: SettingField[] }) {
  const t = useT();
  const read = () => Object.fromEntries(fields.map((f) => [f.key, String(settings[f.key] ?? "")]));
  const [form, setForm] = useState<Record<string, string>>(read);
  const { pending, error, setError, run } = useSave(() => {});
  const saved = read();
  const changed = fields.filter((f) => form[f.key] !== saved[f.key]);

  function save() {
    if (fields.some((f) => f.required && !form[f.key].trim())) return setError(t("msg.requiredField"));
    run(() =>
      updateSettings(
        Object.fromEntries(changed.map((f) => [f.key, f.kind === "number" ? Number(form[f.key]) : form[f.key].trim()])),
      ),
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="max-w-2xl"
    >
      <div className="grid sm:grid-cols-2 gap-x-4 gap-y-3.5">
        {fields.map((f) => {
          const common = {
            value: form[f.key],
            onChange: (e: { target: { value: string } }) => setForm({ ...form, [f.key]: e.target.value }),
          };
          return (
            <Field
              key={f.key}
              label={t(f.label)}
              required={f.required}
              hint={
                f.kind === "prefix"
                  ? t("page.settings.example", { v: `${form[f.key]}-${new Date().getFullYear()}-0001` })
                  : f.hint && t(f.hint)
              }
              className={f.wide || f.kind === "long" ? "sm:col-span-2" : undefined}
            >
              {f.kind === "long" ? (
                <Textarea rows={4} {...common} />
              ) : f.kind === "number" ? (
                <NumberInput min={0} step="any" {...common} />
              ) : (
                <Input dir={f.ltr || f.kind === "prefix" || isLatin(form[f.key]) ? "ltr" : undefined} {...common} />
              )}
            </Field>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending || changed.length === 0}>
          {t("action.save")}
        </Button>
        {changed.length > 0 && <span className="text-2xs text-muted">{t("settings.unsaved")}</span>}
      </div>
      <div className="mt-3">
        <FormError>{error}</FormError>
      </div>
    </form>
  );
}
