"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { isTouch } from "@/lib/touch";

/** Long enough to be a pause in typing, short enough that nothing is lost. */
const AUTOSAVE_MS = 900;

/**
 * Text you edit where you read it. It saves by itself: after a pause, on
 * leaving the field, and when the record closes under it.
 */
export function InlineText({
  value,
  onSave,
  label,
  placeholder,
  required = false,
  singleLine = false,
  disabled = false,
  autoFocus = false,
  ltr = false,
  live: everyKey = false,
  inputMode,
  className,
}: {
  value: string;
  onSave: (next: string) => void;
  label: string;
  placeholder?: string;
  /** An emptied field goes back to what it said. */
  required?: boolean;
  /** Enter finishes instead of starting a new line. */
  singleLine?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** For serial numbers and codes. */
  ltr?: boolean;
  /** Report every keystroke: for a record that is not saved yet. */
  live?: boolean;
  /** Which keyboard a phone brings up. */
  inputMode?: "tel" | "email" | "numeric";
  className?: string;
}) {
  // What is being typed; null when the field simply shows the saved value.
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = draft ?? value;

  // The last text handed to onSave, so one edit is never sent twice.
  const sent = useRef(value);
  const live = useRef({ draft, onSave, required });
  live.current = { draft, onSave, required };
  if (draft === null) sent.current = value;

  function flush() {
    const { draft: d, onSave: save, required: must } = live.current;
    if (d === null || d === sent.current || (must && !d.trim())) return;
    sent.current = d;
    save(d);
  }

  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  useEffect(() => () => flush(), []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={text}
      inputMode={inputMode}
      // An empty field has no letters to take a direction from: follow the page.
      dir={ltr ? "ltr" : text ? "auto" : undefined}
      disabled={disabled}
      autoFocus={autoFocus && !isTouch()}
      aria-label={label}
      aria-required={required || undefined}
      placeholder={disabled ? undefined : placeholder}
      onChange={(e) => {
        const next = singleLine ? e.target.value.replace(/\n/g, " ") : e.target.value;
        setDraft(next);
        if (everyKey) {
          sent.current = next;
          onSave(next);
        }
      }}
      onBlur={() => {
        flush();
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" || (singleLine && e.key === "Enter")) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "block w-full resize-none overflow-hidden bg-transparent rounded-sm px-2 py-1.5 -mx-2 [width:calc(100%+1rem)]",
        "text-start placeholder:text-faint transition-colors outline-none",
        !disabled && "hover:bg-sunken focus:bg-sunken",
        // Physical on purpose: `start` would follow the text's own direction and
        // send a Latin name to the far side of an Arabic page.
        "[html[dir=rtl]_&]:text-right [html[dir=ltr]_&]:text-left",
        className,
      )}
    />
  );
}

/** A figure edited in place. Saves on Enter or on leaving the field. */
export function InlineNumber({
  value,
  onSave,
  onClear,
  placeholder,
  label,
  min = 0,
  step = "any",
  className,
}: {
  /** Null shows an empty field. */
  value: number | null;
  onSave: (next: number) => void;
  /** Lets the field be emptied. Without it, an emptied field goes back to what it said. */
  onClear?: () => void;
  placeholder?: string;
  label: string;
  min?: number;
  step?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  return (
    <input
      type="number"
      inputMode="decimal"
      dir="ltr"
      min={min}
      step={step}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? (value === null ? "" : String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => {
        cancelled.current = false;
        e.currentTarget.select();
      }}
      onBlur={() => {
        const next = Number(draft);
        if (!cancelled.current && draft === "" && value !== null) onClear?.();
        if (!cancelled.current && draft !== null && draft !== "" && next >= min && next !== value) onSave(next);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        e.preventDefault();
        cancelled.current = e.key === "Escape";
        e.currentTarget.blur();
      }}
      className={cn(
        "num h-10 md:h-8 rounded-sm bg-transparent px-2 placeholder:text-faint text-sm md:text-xs outline-none transition-colors",
        "hover:bg-sunken focus:bg-sunken [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
        className,
      )}
    />
  );
}
