"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { isTouch, TOUCH_QUERY } from "@/lib/touch";
import { IconCheck, IconSearch } from "./icons";

export interface PickerOption {
  value: string;
  /** What the search matches, and what shows unless `node` is given. */
  label: string;
  node?: ReactNode;
  /** The row in a phone's own list, which shows text only. The label when left out. */
  plain?: string;
  /** Muted text at the end of the row: a stock count, a serial number. */
  hint?: ReactNode;
  group?: string;
}

/** Longer than this, a list without a search box is a long way to scroll. */
const NATIVE_MAX = 40;

function watchTouch(onChange: () => void) {
  const query = window.matchMedia(TOUCH_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Choose one thing from a menu that opens on the value itself. This is how a
 * property is edited in place on a record; a form still uses `Select`.
 *
 * Radix Popover places it and returns focus, cmdk does the search and the
 * arrow keys. On a phone it is the phone's own list instead, up to NATIVE_MAX
 * rows: a real `<select>`, unseen, lies over the same trigger.
 */
export function Picker({
  options,
  value,
  onChange,
  children,
  label,
  search = options.length > 7,
  clearLabel,
  disabled,
  className,
  align = "start",
}: {
  options: PickerOption[];
  value?: string | null;
  onChange: (value: string) => void;
  /** The trigger's content. */
  children: ReactNode;
  /** Names the trigger and the menu for a screen reader. */
  label: string;
  search?: boolean;
  /** Adds a first row that sets the value to "". */
  clearLabel?: string;
  disabled?: boolean;
  className?: string;
  align?: "start" | "end";
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const touch = useSyncExternalStore(watchTouch, isTouch, () => false);

  function pick(next: string) {
    setOpen(false);
    if (next !== (value ?? "")) onChange(next);
  }

  const groups = [...new Set(options.map((o) => o.group))];

  if (touch && options.length <= NATIVE_MAX) {
    return (
      <span
        className={cn(
          "relative has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-offset-1",
          className,
        )}
      >
        {children}
        {!disabled && (
          <select
            aria-label={label}
            value={value ?? ""}
            onChange={(e) => pick(e.target.value)}
            // 16px, or iOS zooms the page in on it.
            className="absolute inset-0 size-full opacity-0 text-sm cursor-pointer"
          >
            {/* What it stands on before a choice is made; never a choice itself. */}
            {clearLabel ? <option value="">{clearLabel}</option> : <option value="" disabled hidden>{label}</option>}
            {groups.map((g) => {
              const rows = options
                .filter((o) => o.group === g)
                .map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.plain ?? o.label}
                  </option>
                ));
              return g ? <optgroup key={g} label={g}>{rows}</optgroup> : rows;
            })}
          </select>
        )}
      </span>
    );
  }

  const row =
    "flex items-center gap-2 px-2 min-h-11 md:min-h-9 rounded-xs text-xs cursor-pointer select-none " +
    "data-[selected=true]:bg-sunken";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger disabled={disabled} aria-label={label} className={className}>
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={4}
          collisionPadding={12}
          aria-label={label}
          // On a phone, focusing the search box would throw the keyboard over
          // the very list you came to read.
          onOpenAutoFocus={(e) => {
            if (window.matchMedia("(pointer: coarse)").matches) e.preventDefault();
          }}
          className="anim-pop z-[60] w-72 max-w-[calc(100vw-1.5rem)] rounded-md border border-line bg-surface shadow-pop outline-none"
        >
          <Command
            loop
            label={label}
            defaultValue={value ?? undefined}
            filter={(_, query, keywords) =>
              keywords?.join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) ? 1 : 0
            }
            className="outline-none"
          >
            {search ? (
              <div className="flex items-center gap-2 px-3 hairline-b text-faint">
                <IconSearch size={15} className="shrink-0" />
                <Command.Input
                  placeholder={t("action.search")}
                  className="h-11 md:h-10 flex-1 min-w-0 bg-transparent text-sm md:text-xs text-ink outline-none placeholder:text-faint"
                />
              </div>
            ) : (
              // cmdk listens for keys on its input, so a short menu keeps one
              // that only a keyboard ever meets.
              <Command.Input className="sr-only" aria-label={label} />
            )}
            <Command.List className="max-h-[min(26rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain p-1">
              <Command.Empty className="px-2 py-4 text-center text-2xs text-muted">
                {t("empty.noResults")}
              </Command.Empty>
              {clearLabel && (
                <Command.Item value="" keywords={[clearLabel]} onSelect={() => pick("")} className={cn(row, "text-muted")}>
                  {clearLabel}
                </Command.Item>
              )}
              {groups.map((g) => (
                <Command.Group
                  key={g ?? ""}
                  heading={g}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:text-muted"
                >
                  {options
                    .filter((o) => o.group === g)
                    .map((o) => (
                      <Command.Item
                        key={o.value}
                        value={o.value}
                        keywords={[o.label]}
                        onSelect={() => pick(o.value)}
                        className={row}
                      >
                        <span className="min-w-0 flex-1 truncate">{o.node ?? <bdi>{o.label}</bdi>}</span>
                        {o.hint && <span className="shrink-0 text-2xs text-muted">{o.hint}</span>}
                        {o.value === value && <IconCheck size={15} className="shrink-0 text-accent" />}
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
