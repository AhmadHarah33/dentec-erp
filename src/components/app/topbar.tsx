"use client";

import { useT } from "@/lib/i18n/context";
import { IconButton } from "@/components/ui/list-toolbar";
import { IconSearch } from "@/components/ui/icons";
import { openSearch } from "./global-search";
import { BellMenu } from "./bell";
import { Brand } from "./sidebar";
import { UserMenu } from "./user-menu";

/**
 * The phone's top bar: the wordmark at the physical left in both languages,
 * search and the account at the other side. A desktop has the sidebar, and a
 * phone turned sideways gives the room to the page.
 */
export function Topbar() {
  const t = useT();
  return (
    <header className="lg:hidden sideways:hidden sticky top-0 z-30 no-print bg-surface/95 backdrop-blur-sm hairline-b pt-[env(safe-area-inset-top)]">
      <div className="h-14 px-4 flex items-center justify-between">
        <Brand className="rtl:order-last" />
        <div className="flex items-center gap-1.5 -mx-1 rtl:flex-row-reverse">
          <IconButton label={t("action.search")} onClick={openSearch}>
            <IconSearch size={20} />
          </IconButton>
          <BellMenu variant="phone" />
          <UserMenu variant="phone" />
        </div>
      </div>
    </header>
  );
}
