"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isActive, navFor } from "@/lib/nav";
import { useT } from "@/lib/i18n/context";
import { IconSearch } from "@/components/ui/icons";
import { openSearch } from "./global-search";
import { QuickCreate } from "./quick-create";
import { UserMenu } from "./user-menu";
import { useMember } from "./member-context";

/** Every destination this role has. Used by the sidebar and the phone menu. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const { role } = useMember();

  return (
    <nav aria-label={t("nav.menu")}>
      {navFor(role).map((group, i) => (
        <ul key={group[0].href} className={cn("space-y-0.5", i > 0 && "hairline-t mt-2.5 pt-2.5")}>
          {group.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 h-12 lg:h-10 px-2.5 rounded-btn text-xs font-medium transition-colors duration-[var(--dur-swift)]",
                    active ? "bg-cream text-ink font-semibold" : "text-muted hover:text-ink hover:bg-cream/60",
                  )}
                >
                  <item.icon size={20} className="shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

/**
 * The wordmark itself, SVG first since every browser in use renders it; the
 * PNG only covers a `<picture>` source that can't decode SVG at all.
 */
export function Logo({ className }: { className?: string }) {
  const t = useT();
  return (
    <picture>
      <source srcSet="/logo.svg" type="image/svg+xml" />
      <img src="/logo.png" alt={t("app.name")} className={cn("w-auto", className)} />
    </picture>
  );
}

/** Logo and "ERP", left to right in both languages, always the way home. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" dir="ltr" className={cn("flex items-center gap-2.5 h-11", className)}>
      <Logo className="h-[23px]" />
      <span className="text-base font-medium text-brand leading-none">ERP</span>
    </Link>
  );
}

export function Sidebar() {
  const t = useT();
  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-rail shadow-rail h-dvh sticky top-0 z-10 no-print">
      <div className="flex items-center gap-1.5 p-2.5 pt-3.5">
        <button
          type="button"
          onClick={openSearch}
          className="flex-1 min-w-0 flex items-center gap-2.5 h-10 px-2.5 rounded-btn border border-line bg-surface text-xs text-muted hover:border-line-strong transition-colors"
        >
          <IconSearch size={18} className="shrink-0" />
          <span className="flex-1 text-start truncate">{t("action.search")}</span>
          <kbd dir="ltr" className="font-sans text-2xs text-faint">
            Ctrl K
          </kbd>
        </button>
        <QuickCreate />
      </div>
      <div className="overflow-y-auto flex-1 px-2.5 pb-3">
        <NavList />
      </div>
      <div className="p-2.5 hairline-t">
        <UserMenu variant="sidebar" />
      </div>
    </aside>
  );
}
