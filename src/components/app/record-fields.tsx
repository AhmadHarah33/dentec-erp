"use client";

import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/context";
import { InlineText } from "@/components/ui/inline-edit";

/**
 * The lines a record window is made of: an icon and a name, then a value that
 * is edited where it stands. Shared by the repair card and the customer.
 */
export const VALUE =
  "flex items-center gap-2 min-w-0 max-w-full w-fit px-2 min-h-11 md:min-h-9 rounded-sm text-xs text-start";
export const EDITABLE = cn(VALUE, "hover:bg-sunken data-[state=open]:bg-sunken transition-colors cursor-pointer");

export function Property({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-start">
      <dt className="flex items-center gap-2 min-h-11 md:min-h-9 text-xs text-muted">
        <Icon size={17} className="shrink-0" />
        <span className="truncate" title={label}>{label}</span>
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 pt-5 hairline-t">
      <h3 className="text-sm font-semibold mb-1">{title}</h3>
      {children}
    </section>
  );
}

export function TextSection({
  id,
  title,
  value,
  placeholder,
  disabled,
  live,
  onSave,
}: {
  id: string;
  title: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  /** Report every keystroke: the record is not saved yet. */
  live?: boolean;
  onSave: (next: string) => void;
}) {
  const { t } = useLocale();
  return (
    <Section title={title}>
      {disabled && !value ? (
        <p className="text-xs text-faint">{t("job.empty")}</p>
      ) : (
        <InlineText
          key={id}
          value={value}
          onSave={onSave}
          label={title}
          placeholder={placeholder}
          disabled={disabled}
          live={live}
          className="text-sm md:text-xs leading-relaxed"
        />
      )}
    </Section>
  );
}
