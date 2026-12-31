import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { isTouch } from "@/lib/touch";
import { IconChevronDown } from "./icons";

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = "primary" | "default" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-btn border font-semibold " +
  "transition-[background-color,border-color,color,transform] duration-[var(--dur-swift)] select-none whitespace-nowrap " +
  "active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none disabled:active:scale-100";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white border-accent hover:bg-accent-strong hover:border-accent-strong",
  default: "bg-surface text-ink border-line-strong/70 hover:bg-sunken",
  ghost: "bg-transparent text-muted border-transparent hover:bg-sunken hover:text-ink",
  danger: "bg-surface text-danger border-line hover:bg-danger-soft hover:border-danger",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "hit h-8 px-2.5 text-2xs",
  md: "hit h-9 px-3.5 text-xs",
};

export function Button({
  variant = "default",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      {...props}
    />
  );
}

/** Same skin as Button, for links. */
export function LinkButton({
  variant = "default",
  size = "md",
  className,
  children,
  ...props
}: React.ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <Link
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      {...props}
    >
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

// No width here on purpose: controls default to 100% via a base-layer rule in
// globals.css, which a `w-36` utility at the call site can still override. A
// `w-full` baked in here would win against those utilities instead.
const CONTROL =
  "h-9 rounded-sm border border-line-strong bg-surface px-3 text-sm md:text-xs text-ink " +
  "placeholder:text-faint transition-colors hover:border-faint " +
  "focus:border-accent disabled:bg-sunken disabled:text-muted";

/**
 * `autoFocus` is for a desktop. On a phone it would throw the keyboard up while
 * the sheet is still arriving, and iOS then pushes the whole screen up.
 */
export function Input({ className, autoFocus, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, className)} autoFocus={autoFocus && !isTouch()} {...props} />;
}

/** Numeric input: LTR digits and tabular figures even inside an RTL form. */
export function NumberInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="number"
      dir="ltr"
      className={cn(CONTROL, "text-end [font-variant-numeric:tabular-nums]", className)}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cn("select-box relative block", className)}>
      <select className={cn(CONTROL, "appearance-none cursor-pointer pe-7 truncate")} {...props}>
        {children}
      </select>
      <IconChevronDown className="absolute end-2 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
    </span>
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cn(CONTROL, "h-auto min-h-20 py-2 leading-relaxed", className)} {...props} />
  );
}

export function Field({
  label,
  hint,
  required,
  className,
  children,
}: {
  label?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <span className="text-2xs font-medium text-muted">
          {label}
          {required && <span className="text-danger ms-0.5">*</span>}
        </span>
      )}
      {children}
      {hint && <span className="text-2xs text-faint leading-snug">{hint}</span>}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Badge                                                               */
/* ------------------------------------------------------------------ */

/**
 * Status is read by colour before it is read by word, so every state in the
 * system maps to one of these. `accent` means open, `progress` means being
 * worked on, `success` means finished and correct, `warn` means needs a look,
 * `danger` means wrong.
 */
export type Tone = "neutral" | "accent" | "success" | "danger" | "warn" | "progress" | "muted";

const TONES: Record<Tone, string> = {
  neutral: "bg-press text-ink",
  accent: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
  progress: "bg-progress-soft text-progress",
  muted: "bg-sunken text-muted",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center h-[22px] px-2 rounded-xs text-2xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A bare status marker: a 5px dot plus a label, for dense tables. */
export function Dot({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  const color =
    tone === "accent"
      ? "bg-accent"
      : tone === "success"
        ? "bg-success"
        : tone === "danger"
          ? "bg-danger"
          : tone === "warn"
            ? "bg-warn"
            : tone === "progress"
              ? "bg-progress"
              : "bg-faint";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full shrink-0", color)} />
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("border border-line bg-surface rounded-lg min-w-0", className)}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  meta,
  action,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 h-11">
      <div className="flex items-baseline gap-2 min-w-0">
        <h2 className="text-sm font-semibold truncate">{title}</h2>
        {meta && <span className="text-2xs text-faint truncate">{meta}</span>}
      </div>
      {action}
    </div>
  );
}

/**
 * A row of mutually exclusive options as text tabs — day / week / month above a
 * chart, or a status filter above a table. Use it instead of a Select when
 * there are three or four choices and the current one should stay visible.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-0.5 sm:gap-1"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "hit h-9 px-2 sm:px-3 rounded-sm text-xs font-medium whitespace-nowrap transition-colors",
              active
                ? "bg-sunken text-ink font-semibold"
                : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Numbers get their own component so the tabular/LTR treatment is never forgotten. */
export function Num({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  /** Native tooltip — used to explain a flagged figure, e.g. over credit limit. */
  title?: string;
}) {
  return (
    <span className={cn("num", className)} title={title}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

const AVATAR_TINTS = [
  "bg-accent-soft text-accent",
  "bg-warn-soft text-warn",
  "bg-success-soft text-success",
  "bg-progress-soft text-progress",
  "bg-danger-soft text-danger",
];

/**
 * A letter that stands in for a picture. Square for a company, round for a
 * colleague. The tint is derived from the name, so it never changes and never
 * means anything.
 */
export function Avatar({
  name,
  person = false,
  className,
}: {
  name: string;
  person?: boolean;
  className?: string;
}) {
  // Clinics mostly start with the same word or article; the letter after it
  // tells them apart.
  const word = name.trim().replace(/^(عيادة|عيادات|مركز|مشفى|مستشفى|شركة|Dt\.|Dr\.|د\.)\s+/u, "");
  const letter = (word.replace(/^ال/u, "")[0] ?? "?").toUpperCase();
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid place-items-center shrink-0 font-semibold leading-none",
        person ? "size-6 rounded-full text-2xs" : "size-9 rounded-sm text-xs",
        AVATAR_TINTS[hash % AVATAR_TINTS.length],
        className,
      )}
    >
      {letter}
    </span>
  );
}
