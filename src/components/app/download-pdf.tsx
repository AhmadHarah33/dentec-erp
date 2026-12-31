"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/lib/i18n/context";
import { Button } from "@/components/ui/primitives";
import { IconDownload, IconMail } from "@/components/ui/icons";
import { PDF } from "@/lib/demo";

/** The PDF as a file, named by the server after the document rather than the route. */
async function fetchPdf(url: string, fallback: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  const match = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get("Content-Disposition") ?? "");
  return new File([await response.blob()], match ? decodeURIComponent(match[1]) : fallback, { type: "application/pdf" });
}

/**
 * Hands the PDF to the phone's own share sheet: WhatsApp, mail, anything
 * installed. Shown only where the browser can share a file; everywhere else
 * the download button does the job.
 */
export function SharePdfButton({ url, name, onShared }: { url: string; name: string; onShared: () => void }) {
  const { t } = useLocale();
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Made, but the browser wants a fresh tap before it opens the sheet. */
  const [ready, setReady] = useState<File | null>(null);

  useEffect(() => {
    const probe = new File([""], "a.pdf", { type: "application/pdf" });
    setCan(PDF && Boolean(navigator.canShare?.({ files: [probe] })));
  }, []);
  if (!can) return null;

  async function share() {
    setBusy(true);
    setFailed(false);
    let file = ready;
    try {
      file ??= await fetchPdf(url, `${name}.pdf`);
      await navigator.share({ files: [file], title: name });
      setReady(null);
      onShared();
    } catch (error) {
      const why = error instanceof DOMException ? error.name : "";
      // Closing the sheet is a choice, not a failure.
      if (why === "NotAllowedError" && !ready) setReady(file);
      else if (why !== "AbortError") setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button onClick={share} disabled={busy}>
      <IconMail size={18} />
      {t(busy ? "print.preparing" : failed ? "print.failed" : ready ? "quote.shareReady" : "quote.sharePdf")}
    </Button>
  );
}

/**
 * Fetches the PDF and hands it to the browser as a save.
 *
 * A plain `<a download>` would be simpler, but the route can fail — a missing
 * Chromium on a fresh checkout is the usual reason — and a link has nowhere
 * to put that. Fetching lets the button say "preparing", then either save the
 * file or report why it could not, instead of navigating away to a JSON error.
 */
export function DownloadPdfButton({
  kind,
  id,
  href,
}: {
  kind?: "invoices" | "purchases" | "quotes";
  id: string;
  /** Full URL of the PDF route, for documents that do not follow /api/<kind>/<id>/pdf. */
  href?: string;
}) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const file = await fetchPdf(href ?? `/api/${kind}/${id}/pdf`, `${id}.pdf`);
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      // Revoking immediately can cancel the save in some browsers.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  // The demo host has no Chromium to make the PDF; the print view still works.
  if (!PDF) return null;

  return (
    <Button onClick={download} disabled={busy}>
      <IconDownload />
      {busy ? t("print.preparing") : failed ? t("print.failed") : t("print.download")}
    </Button>
  );
}
