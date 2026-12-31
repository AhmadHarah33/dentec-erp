"use client";

import { useRef, useState, useTransition, type ComponentType } from "react";
import type { JobCardTemplate, JobField, JobFieldType, ServiceStatus } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { isTouch } from "@/lib/touch";
import { useLocale } from "@/lib/i18n/context";
import { translatorFor } from "@/lib/i18n";
import { builtIn, FIELD_TYPES, isSection, resolveTemplate } from "@/lib/job-template";
import { SERVICE_STATUSES, serviceKey } from "@/lib/labels";
import { updateSettings } from "@/app/actions/admin";
import { Button } from "@/components/ui/primitives";
import { Picker } from "@/components/ui/picker";
import { RecordWindow } from "@/components/ui/record-window";
import { useToast } from "@/components/ui/toast";
import { StatusDot } from "@/components/app/status-pill";
import {
  IconBoard,
  IconCalendar,
  IconChoices,
  IconClinic,
  IconCoins,
  IconDocument,
  IconEye,
  IconEyeOff,
  IconGrip,
  IconHash,
  IconLayers,
  IconLoader,
  IconPlus,
  IconShieldCheck,
  IconText,
  IconToggle,
  IconTrash,
  IconUser,
  IconWrench,
} from "@/components/ui/icons";

type IconType = ComponentType<{ size?: number; className?: string }>;

export const FIELD_ICON: Record<JobFieldType, IconType> = {
  text: IconText,
  number: IconHash,
  date: IconCalendar,
  choice: IconChoices,
  yesno: IconToggle,
};

const BUILT_IN_ICON: Record<string, IconType> = {
  status: IconLoader,
  customer: IconClinic,
  technician: IconUser,
  machine: IconWrench,
  serial: IconHash,
  date: IconCalendar,
  warranty: IconShieldCheck,
  labor: IconCoins,
  diagnosis: IconText,
  parts: IconLayers,
  notes: IconDocument,
};

const NAME_INPUT =
  "min-w-0 flex-1 h-11 md:h-9 px-2 rounded-sm bg-transparent text-sm md:text-xs outline-none " +
  "placeholder:text-ink hover:bg-sunken focus:bg-sunken focus:placeholder:text-faint transition-colors";

const TOGGLE = "shrink-0 grid place-items-center size-11 md:size-9 rounded-sm transition-colors hover:bg-sunken";

/**
 * The owner arranges the repair card here: what it asks, in which order, under
 * which names, and what shows on the board. Nothing changes for anyone until
 * it is saved.
 */
export function JobTemplateEditor({
  open,
  onClose,
  template,
}: {
  open: boolean;
  onClose: () => void;
  template: JobCardTemplate;
}) {
  const { t } = useLocale();
  return open ? (
    <Editor onClose={onClose} template={template} />
  ) : (
    // Kept mounted empty so the window can fade out.
    <RecordWindow open={false} onClose={onClose} title={t("template.edit")}>
      {null}
    </RecordWindow>
  );
}

function Editor({ onClose, template }: { onClose: () => void; template: JobCardTemplate }) {
  const { t, locale } = useLocale();
  // The built-in stage names, not the ones the owner already gave them.
  const plain = translatorFor(locale);
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState(template);
  const [fresh, setFresh] = useState<string | null>(null);

  const setField = (id: string, patch: Partial<JobField>) =>
    setForm((f) => ({ ...f, fields: f.fields.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  /** Moves a field to where another one of the same kind sits. */
  const move = (id: string, over: string) =>
    setForm((f) => {
      const from = f.fields.findIndex((x) => x.id === id);
      const to = f.fields.findIndex((x) => x.id === over);
      if (from < 0 || to < 0 || from === to) return f;
      const fields = [...f.fields];
      fields.splice(to, 0, ...fields.splice(from, 1));
      return { ...f, fields };
    });

  function add(type: string) {
    const id = `x_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    setForm((f) => ({
      ...f,
      fields: [...f.fields, { id, type: type as JobFieldType, label: "", onCard: false }],
    }));
    setFresh(id);
  }

  const unnamed = form.fields.some((f) => f.type && !f.label?.trim());

  function save() {
    startTransition(async () => {
      const result = await updateSettings({ jobCard: form });
      if (!result.ok) {
        toast(t(result.errorKey as MessageKey), "danger");
        return;
      }
      toast(t("template.saved"));
      onClose();
    });
  }

  const details = form.fields.filter((f) => !isSection(f));
  const sections = form.fields.filter(isSection);
  const row = (list: JobField[]) => (f: JobField) => (
    <FieldRow
      key={f.id}
      field={f}
      list={list.map((x) => x.id)}
      autoFocus={f.id === fresh}
      onChange={(patch) => setField(f.id, patch)}
      onMove={(over) => move(f.id, over)}
      onRemove={() => setForm((x) => ({ ...x, fields: x.fields.filter((y) => y.id !== f.id) }))}
    />
  );

  return (
    <RecordWindow
      open
      onClose={onClose}
      title={t("template.edit")}
      footer={
        <>
          <Button variant="primary" onClick={save} disabled={pending || unnamed}>
            {t("action.save")}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button
            variant="ghost"
            className="sm:ms-auto"
            disabled={pending}
            onClick={() =>
              // Fields the owner added stay: removing those is its own choice.
              setForm((f) => ({
                fields: [...resolveTemplate().fields, ...f.fields.filter((x) => x.type)],
              }))
            }
          >
            {t("template.reset")}
          </Button>
        </>
      }
    >
      <input
        value={form.title ?? ""}
        maxLength={80}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        placeholder={t("job.title")}
        aria-label={t("template.question")}
        className="w-[calc(100%+1rem)] -mx-2 px-2 py-1.5 rounded-sm bg-transparent text-2xl font-bold outline-none placeholder:text-ink hover:bg-sunken focus:bg-sunken focus:placeholder:text-faint transition-colors"
      />
      <p className="text-2xs text-muted mt-1 mb-5">{t("template.hint")}</p>

      <Heading title={t("template.details")} />
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-2xs text-muted mb-1">
        <span className="inline-flex items-center gap-1.5">
          <IconBoard size={15} className="text-accent" />
          {t("template.onCard")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <IconEye size={15} />
          {t("template.show")}
        </span>
      </p>
      <ul>{details.map(row(details))}</ul>
      <Picker
        label={t("template.add")}
        onChange={add}
        className="flex items-center gap-1.5 min-h-11 md:min-h-9 px-2 mt-1 rounded-sm text-xs text-muted hover:text-ink hover:bg-sunken data-[state=open]:bg-sunken transition-colors"
        options={FIELD_TYPES.map((type) => {
          const Icon = FIELD_ICON[type];
          const label = t(`template.type.${type}` as MessageKey);
          return {
            value: type,
            label,
            group: t("template.add"),
            node: (
              <span className="flex items-center gap-2.5">
                <Icon size={17} className="text-muted" />
                {label}
              </span>
            ),
          };
        })}
      >
        <IconPlus size={16} />
        {t("template.add")}
      </Picker>

      <Heading title={t("template.sections")} className="mt-6" />
      <ul>{sections.map(row(sections))}</ul>

      <Heading title={t("template.stages")} className="mt-6" />
      <ul className="grid sm:grid-cols-2 gap-x-6">
        {SERVICE_STATUSES.map((s: ServiceStatus) => (
          <li key={s} className="flex items-center gap-2 ps-2">
            <StatusDot status={s} />
            <input
              value={form.stages?.[s] ?? ""}
              maxLength={40}
              onChange={(e) => setForm({ ...form, stages: { ...form.stages, [s]: e.target.value } })}
              placeholder={plain(serviceKey(s))}
              aria-label={plain(serviceKey(s))}
              className={NAME_INPUT}
            />
          </li>
        ))}
      </ul>
    </RecordWindow>
  );
}

function Heading({ title, className }: { title: string; className?: string }) {
  return <h3 className={cn("text-sm font-semibold mb-1", className)}>{title}</h3>;
}

function FieldRow({
  field,
  list,
  autoFocus,
  onChange,
  onMove,
  onRemove,
}: {
  field: JobField;
  /** Ids in this list, in order. */
  list: string[];
  autoFocus: boolean;
  onChange: (patch: Partial<JobField>) => void;
  onMove: (over: string) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useLocale();
  const ref = useRef<HTMLLIElement>(null);
  const [held, setHeld] = useState(false);
  const base = builtIn(field.id);
  const usual = base ? t(base.labelKey) : t(`template.type.${field.type}` as MessageKey);
  const called = field.label || usual;
  const Icon = field.type ? FIELD_ICON[field.type] : BUILT_IN_ICON[field.id];
  const canShow = field.type !== undefined || base?.onCard !== undefined;
  const at = list.indexOf(field.id);

  return (
    <li
      ref={ref}
      data-field={field.id}
      className={cn("rounded-sm transition-colors", held && "bg-sunken", field.hidden && "[&_input]:opacity-50")}
    >
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={`${t("template.move")}: ${called}`}
          title={t("template.move")}
          className="shrink-0 grid place-items-center w-8 h-11 md:w-6 md:h-9 rounded-sm text-faint hover:text-ink touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setHeld(true);
          }}
          onPointerMove={(e) => {
            if (!held) return;
            for (const el of ref.current?.parentElement?.children ?? []) {
              const r = el.getBoundingClientRect();
              const over = (el as HTMLElement).dataset.field;
              // Past its middle, so two rows of different height do not flicker.
              const mid = r.top + r.height / 2;
              if (!over || over === field.id) continue;
              const i = list.indexOf(over);
              if ((i < at && e.clientY < mid) || (i > at && e.clientY > mid)) {
                onMove(over);
                if (i < at) break;
              }
            }
          }}
          onPointerUp={() => setHeld(false)}
          onPointerCancel={() => setHeld(false)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
            if (!step) return;
            e.preventDefault();
            const next = list[at + step];
            if (next) onMove(next);
          }}
        >
          <IconGrip size={16} />
        </button>
        <Icon size={17} className="shrink-0 text-muted mx-1" />
        <input
          value={field.label ?? ""}
          maxLength={60}
          autoFocus={autoFocus && !isTouch()}
          onChange={(e) => onChange({ label: e.target.value })}
          placeholder={field.type ? t("template.name") : usual}
          aria-label={`${t("template.name")}: ${usual}`}
          className={cn(NAME_INPUT, field.type && "placeholder:text-faint")}
        />
        {field.type && <span className="hidden sm:block shrink-0 text-2xs text-faint px-2">{usual}</span>}
        {canShow && !field.hidden && (
          <button
            type="button"
            aria-pressed={field.onCard === true}
            aria-label={`${t("template.onCard")}: ${called}`}
            title={t("template.onCard")}
            onClick={() => onChange({ onCard: !field.onCard })}
            className={cn(TOGGLE, field.onCard ? "text-accent" : "text-line-strong hover:text-muted")}
          >
            <IconBoard size={17} />
          </button>
        )}
        {field.type ? (
          <button
            type="button"
            aria-label={`${t("action.delete")}: ${called}`}
            title={t("action.delete")}
            onClick={onRemove}
            className={cn(TOGGLE, "text-faint hover:text-danger")}
          >
            <IconTrash size={17} />
          </button>
        ) : base?.locked ? (
          <span className="shrink-0 w-11 md:w-9" />
        ) : (
          <button
            type="button"
            aria-pressed={!field.hidden}
            aria-label={`${t("template.show")}: ${called}`}
            title={t("template.show")}
            onClick={() => onChange({ hidden: !field.hidden })}
            className={cn(TOGGLE, field.hidden ? "text-line-strong" : "text-muted")}
          >
            {field.hidden ? <IconEyeOff size={17} /> : <IconEye size={17} />}
          </button>
        )}
      </div>
      {field.type === "choice" && (
        <input
          defaultValue={(field.options ?? []).join(locale === "ar" ? "، " : ", ")}
          onChange={(e) =>
            onChange({
              options: [...new Set(e.target.value.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean))],
            })
          }
          placeholder={t("template.options")}
          aria-label={`${t("template.options")}: ${called}`}
          className="ms-14 mb-2 w-[calc(100%-3.5rem)] h-11 md:h-9 px-2 rounded-sm bg-sunken text-sm md:text-2xs outline-none placeholder:text-faint"
        />
      )}
    </li>
  );
}
