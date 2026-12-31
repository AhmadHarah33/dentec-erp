"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isActive, phoneNavFor } from "@/lib/nav";
import { useT } from "@/lib/i18n/context";
import { Drawer } from "@/components/ui/drawer";
import { IconMenu } from "@/components/ui/icons";
import { NavList } from "./sidebar";
import { useMember } from "./member-context";

const SLOT =
  "flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-0.5 sideways:flex-row sideways:gap-2 transition-colors duration-[var(--dur-swift)]";

/** The page's name under its icon. */
function Label({ active, children }: { active: boolean; children: ReactNode }) {
  return <span className={cn("max-w-full truncate text-2xs", active && "font-semibold")}>{children}</span>;
}

/**
 * The phone's bottom bar: four pages chosen for the person's role, and a menu
 * that reaches all the others.
 */
export function BottomNav() {
  const t = useT();
  const pathname = usePathname();
  const { role } = useMember();
  const [menu, setMenu] = useState(false);
  const items = phoneNavFor(role);
  const elsewhere = !items.some((i) => isActive(pathname, i));

  return (
    <>
      <nav
        aria-label={t("nav.main")}
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 no-print bg-surface/95 backdrop-blur-sm hairline-t pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex h-[62px] sideways:h-11 px-2">
          {items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(SLOT, active ? "text-ink" : "text-muted")}
              >
                <item.icon size={22} strokeWidth={active ? 2 : 1.5} />
                <Label active={active}>{t(item.labelKey)}</Label>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-haspopup="dialog"
            aria-expanded={menu}
            className={cn(SLOT, elsewhere ? "text-ink" : "text-muted")}
          >
            <IconMenu size={22} strokeWidth={elsewhere ? 2 : 1.5} />
            <Label active={elsewhere}>{t("nav.menu")}</Label>
          </button>
        </div>
      </nav>

      <Drawer open={menu} onClose={() => setMenu(false)} title={t("nav.menu")}>
        <NavList onNavigate={() => setMenu(false)} />
      </Drawer>
    </>
  );
}
