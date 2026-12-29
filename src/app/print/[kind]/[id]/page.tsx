import { notFound } from "next/navigation";
import { getI18n } from "@/lib/i18n/server";
import { DocumentSheet } from "@/components/print/document-sheet";
import { PrintNow } from "@/components/print/print-now";
import { areaOf, isDocumentKind, levelFor, loadDocument } from "@/lib/pdf/document";
import { requireAccess } from "@/lib/auth/server";

/**
 * The bare document, on its own route outside `(app)` so it inherits no
 * sidebar, no top bar and no page padding. Chromium loads this to make the
 * PDF, and a person can open it directly to check what the PDF will say.
 */

export const dynamic = "force-dynamic";

export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<{ now?: string }>;
}) {
  const { kind, id } = await params;
  if (!isDocumentKind(kind)) notFound();
  // Outside (app), so it gets no layout guard — it checks for itself.
  const member = await requireAccess(areaOf(kind), levelFor(kind));

  const { locale } = await getI18n();
  const doc = await loadDocument(kind, id, locale, { id: member.user.id, role: member.role });
  if (!doc) notFound();

  return (
    <main className="bg-white min-h-screen">
      <DocumentSheet {...doc} />
      {(await searchParams).now && <PrintNow />}
    </main>
  );
}
