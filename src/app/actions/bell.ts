"use server";

import { listAudit } from "@/lib/audit";
import { currentMember } from "@/lib/auth/server";
import { BELL_COLLECTIONS, BELL_DAYS, BELL_NEW_DAYS, bellEvents, type BellEvent } from "@/lib/bell";
import { database } from "@/lib/data/store";
import { snapshot } from "@/lib/data/repository";
import { DEMO } from "@/lib/demo";
import { stageNames } from "@/lib/job-template";
import { withNames } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { attempt, fail, ok, type Result } from "./shared";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** What happened, for whoever asks. Every member has a bell; `bellEvents` decides what each may hear. */
export async function readBell(): Promise<Result<{ events: BellEvent[]; seenAt: string }>> {
  return attempt(async () => {
    const member = await currentMember();
    if (!member) return fail("auth.signedOut");
    const me = { id: member.user.id, role: member.role };
    const [log, db, { t, locale }, seen] = await Promise.all([
      listAudit({ collections: BELL_COLLECTIONS, since: daysAgo(BELL_DAYS), limit: 200 }),
      snapshot(),
      getI18n(),
      seenAt(me.id),
    ]);
    const words = withNames(t, stageNames(db.settings.jobCard));
    return ok({ events: bellEvents(log, db, me, locale, words), seenAt: seen ?? daysAgo(BELL_NEW_DAYS) });
  });
}

/** Everything up to now has been seen. Only ever the caller's own bell. */
export async function markBellSeen(): Promise<Result<{ seenAt: string }>> {
  return attempt(async () => {
    const member = await currentMember();
    if (!member) return fail("auth.signedOut");
    const now = new Date().toISOString();
    if (DEMO) (await import("@/lib/data/demo-store")).demoBellSeen()[member.user.id] = now;
    else {
      await database()`
        insert into erp.bell_seen (user_id, seen_at) values (${member.user.id}, ${now})
        on conflict (user_id) do update set seen_at = excluded.seen_at`;
    }
    return ok({ seenAt: now });
  });
}

async function seenAt(userId: string): Promise<string | null> {
  if (DEMO) return (await import("@/lib/data/demo-store")).demoBellSeen()[userId] ?? null;
  const [row] = await database()`select seen_at from erp.bell_seen where user_id = ${userId}`;
  return row ? new Date(row.seen_at as string).toISOString() : null;
}
