"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { signOut } from "@/app/actions/auth";
import { LocaleToggle } from "./locale-toggle";
import { RailLabel } from "./rail";
import { useMember } from "./member-context";

function initials(name: string): string {
  // Two Arabic initials side by side read as a word; one is enough.
  if (/[\u0600-\u06FF]/.test(name)) return name.trim()[0];
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "•";
}

/**
 * Who is signed in, the language, and the way out. `sidebar` is the row at the
 * foot of the sidebar and opens upwards; `phone` is the circle in the top bar.
 */
export function UserMenu({ variant }: { variant: "sidebar" | "phone" }) {
  const t = useT();
  const member = useMember();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const roleLabel = t(`role.${member.role}` as MessageKey);
  const sidebar = variant === "sidebar";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={sidebar ? undefined : member.name}
        data-tip={sidebar ? member.name : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-sm transition-colors",
          sidebar ? "w-full h-11 px-1.5 hover:bg-press/60" : "size-11 justify-center",
          open && sidebar && "bg-press/60",
        )}
      >
        <span className="grid place-items-center size-8 rounded-full border border-accent text-accent bg-surface text-2xs font-semibold shrink-0">
          {initials(member.name)}
        </span>
        {sidebar && (
          <RailLabel className="flex-1 text-start leading-tight">
            <span className="block text-xs font-semibold truncate">{member.name}</span>
            <span className="block text-2xs text-muted truncate">{roleLabel}</span>
          </RailLabel>
        )}
      </button>
      {open && (
        <div
          className={cn(
            "anim-pop absolute z-40 start-0 w-64 bg-surface border border-line rounded-lg shadow-pop p-2",
            sidebar ? "bottom-full mb-2" : "top-full mt-1",
          )}
        >
          <div className="px-2 pt-1 pb-3">
            <div className="text-xs font-semibold truncate">{member.name}</div>
            <div className="text-2xs text-faint truncate text-start">
              <span dir="ltr">{member.email}</span>
            </div>
            {!sidebar && <div className="text-2xs text-muted">{roleLabel}</div>}
          </div>
          <LocaleToggle />
          <form action={signOut} className="hairline-t mt-2 pt-2">
            <button
              type="submit"
              className="w-full h-11 md:h-10 px-2 text-start text-xs text-danger hover:bg-danger-soft rounded-sm transition-colors"
            >
              {t("auth.signOut")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
