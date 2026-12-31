import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Brand, Sidebar } from "@/components/app/sidebar";
import { ScrollColumn } from "@/components/app/scroll-column";
import { BottomNav } from "@/components/app/bottom-nav";
import { GlobalSearch } from "@/components/app/global-search";
import { BellProvider } from "@/components/app/bell";
import { Topbar } from "@/components/app/topbar";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/context";
import { stageNames } from "@/lib/job-template";
import { accentCss } from "@/lib/theme";
import { RAIL_COOKIE } from "@/lib/nav";
import { buildSearchIndex } from "@/lib/search";
import { requireMember } from "@/lib/auth/server";
import { PATH_HEADER } from "@/lib/auth/cookie";
import { areaForPath, opensPath, seesCost } from "@/lib/permissions";
import { MemberProvider } from "@/components/app/member-context";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The search index is plain data, built once here and handed to the client
  // search. A function cannot cross this boundary, so the filtering lives in
  // the client component and only the rows travel.
  // Every page under (app) is members-only. The middleware has already
  // turned away requests with no session; this turns away sessions that do
  // not belong to an active ERP member.
  const member = await requireMember();
  // Before the page starts to stream: a redirect from inside it is carried out
  // by the browser halfway through loading, which Next's router trips over.
  const path = (await headers()).get(PATH_HEADER) ?? "/";
  if (!opensPath(member.role, path)) redirect(`/?denied=${areaForPath(path)}`);
  // The first report is profit; those who may not see costs start at the second.
  if (path === "/reports" && !seesCost(member.role)) redirect("/reports/sales");
  const { locale } = await getI18n();
  const folded = (await cookies()).get(RAIL_COOKIE)?.value === "folded";
  const db = await snapshot();
  const search = buildSearchIndex(db, locale, { id: member.user.id, role: member.role });

  const theme = accentCss(db.settings.accent);

  return (
    <LocaleProvider locale={locale} names={stageNames(db.settings.jobCard)}>
    {theme && <style>{theme}</style>}
    <MemberProvider
      member={{ id: member.user.id, name: member.user.name, email: member.email, role: member.role }}
    >
      <BellProvider>
      <div className="app-shell flex min-h-dvh lg:h-dvh lg:overflow-hidden">
        <Sidebar startFolded={folded} />
        <ScrollColumn>
          <Topbar />
          {/* overflow-x-clip is a guard, not a workaround for sloppy layout:
              one page that overflows would otherwise widen the layout viewport
              for the whole app on a phone, shifting every screen sideways.
              `clip` rather than `hidden` so this never becomes a scroll
              container — sticky children and fixed dialogs keep working. */}
          <main className="relative flex-1 px-4 lg:px-12 pt-5 lg:pt-7 pb-28 lg:pb-14 sideways:pt-2 sideways:pb-16 sideways:ps-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] sideways:pe-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] w-full overflow-x-clip">
            {/* The wordmark sits at the end of the title line on a desktop: the
                top left corner in Arabic. The phone has it in the top bar. */}
            <div className="hidden lg:block absolute top-6 end-12 no-print">
              <Brand />
            </div>
            {/* Wide enough to use a large monitor, short of rows too long to follow. */}
            <div className="max-w-[1760px]">{children}</div>
          </main>
        </ScrollColumn>
      </div>
      <BottomNav />
      <GlobalSearch entries={search} />
      </BellProvider>
    </MemberProvider>
    </LocaleProvider>
  );
}
