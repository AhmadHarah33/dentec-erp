"use client";

import { cn } from "@/lib/cn";

/**
 * One of a few, all of them in sight: how it was paid, what it was for. Quicker
 * than a menu for something entered twenty times a day. Past eight or so
 * choices, use `Select`.
 */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T | "";
  onChange: (next: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            // One stop for the Tab key; the arrows move inside, like native radios.
            tabIndex={on || (!value && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const step = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1 }[e.key];
              if (!step) return;
              e.preventDefault();
              const flip = e.key.startsWith("ArrowL") || e.key.startsWith("ArrowR");
              const rtl = flip && document.documentElement.dir !== "rtl" ? -1 : 1;
              const next = (i + step * rtl + options.length) % options.length;
              onChange(options[next].value);
              (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
            }}
            className={cn(
              "h-11 md:h-9 px-3.5 rounded-btn border text-xs transition-colors active:scale-[0.97] disabled:opacity-40",
              on
                ? "bg-accent-soft border-accent text-accent font-semibold"
                : "bg-surface border-line-strong/70 text-ink hover:bg-sunken",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
