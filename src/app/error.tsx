"use client";

import { useT } from "@/lib/i18n/context";
import AppError from "./(app)/error";

/**
 * The shell itself could not be drawn, which almost always means the database
 * does not answer. Outside the `(app)` group, so it carries the wordmark.
 */
export default function RootError(props: Parameters<typeof AppError>[0]) {
  const t = useT();
  return (
    <main className="min-h-dvh px-4 pt-16">
      <img src="/logo.svg" alt={t("app.name")} className="h-7 w-auto mx-auto" />
      {/* Nothing of the app is on screen to keep, so a full reload is the sure way back. */}
      <AppError {...props} reset={() => window.location.reload()} />
    </main>
  );
}
