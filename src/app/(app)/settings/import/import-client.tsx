"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { previewImport, runImport, type ImportPreview } from "@/app/actions/import";
import { IMPORT_KINDS, MAX_IMPORT_ROWS, columnName, templateRows, toRecords, type ImportKind } from "@/lib/import/kinds";
import { parseCsv } from "@/lib/import/csv";
import { SettingsSection } from "@/components/app/settings-nav";
import { Choice } from "@/components/ui/choice";
import { saveExcel } from "@/lib/excel";
import { Badge, Button, Card, CardHeader, Num } from "@/components/ui/primitives";
import { IconDownload, IconSheet } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";

type Records = Record<string, string>[];

/** A cell from a spreadsheet as the text the importer reads. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

async function readFile(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    // Loaded only when an Excel file is chosen: most imports are CSV.
    const { readSheet } = await import("read-excel-file/browser");
    const rows = await readSheet(file);
    return rows.map((row) => row.map(cellText));
  }
  return parseCsv(await file.text());
}

export function ImportClient() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<ImportKind>("products");
  const [fileName, setFileName] = useState("");
  const [records, setRecords] = useState<Records | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  function reset(nextKind = kind) {
    setKind(nextKind);
    setFileName("");
    setRecords(null);
    setPreview(null);
    setProblem(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function downloadTemplate() {
    const [names, example] = templateRows(kind, locale);
    void saveExcel(
      t(`import.kind.${kind}` as MessageKey),
      names.map((header, i) => ({ header, value: () => example[i] })),
      [null],
      locale === "ar",
    );
  }

  async function onFile(file: File | undefined) {
    setPreview(null);
    setRecords(null);
    setProblem(null);
    if (!file) return;
    setFileName(file.name);
    try {
      const parsed = toRecords(kind, await readFile(file));
      if (parsed.missing.length > 0) {
        setProblem(t("import.missingColumns", { cols: parsed.missing.map((c) => columnName(c, locale)).join(locale === "ar" ? "، " : ", ") }));
        return;
      }
      if (parsed.records.length === 0) {
        setProblem(t("import.empty"));
        return;
      }
      if (parsed.records.length > MAX_IMPORT_ROWS) {
        setProblem(t("import.tooMany", { max: MAX_IMPORT_ROWS }));
        return;
      }
      setRecords(parsed.records);
      startTransition(async () => {
        const result = await previewImport(kind, parsed.records);
        if (result.ok) setPreview(result.data);
        else setProblem(t(result.errorKey as MessageKey));
      });
    } catch {
      setProblem(t("import.badFile"));
    }
  }

  function confirm() {
    if (!records) return;
    setProblem(null);
    startTransition(async () => {
      const result = await runImport(kind, records);
      if (result.ok) {
        toast(t("import.done", { n: result.data.count }));
        reset();
        router.refresh();
      } else {
        setProblem(t(result.errorKey as MessageKey));
        // The data moved under the file: check it again against what is there now.
        const again = await previewImport(kind, records);
        if (again.ok) setPreview(again.data);
      }
    });
  }

  const bad = preview?.results.filter((r) => r.errors.length > 0) ?? [];

  return (
    <>
      <SettingsSection title={t("nav.import")} hint={t("import.subtitle")}>
        <ol className="grid gap-6 max-w-2xl">
          <li>
            <h3 className="text-xs font-semibold mb-2">{t("import.step1")}</h3>
            <Choice
              label={t("import.kind")}
              value={kind}
              onChange={reset}
              options={IMPORT_KINDS.map((k) => ({ value: k, label: t(`import.kind.${k}` as MessageKey) }))}
            />
            <p className="text-2xs text-muted mt-3">{t(`import.hint.${kind}` as MessageKey)}</p>
            <Button onClick={downloadTemplate} className="mt-3">
              <IconDownload size={16} />
              {t("import.template")}
            </Button>
          </li>
          <li>
            <h3 className="text-xs font-semibold mb-2">{t("import.step2")}</h3>
            {/* The browser's own button says "Choose file" in the computer's language, not the app's. */}
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files[0]);
              }}
              className="flex flex-col items-center justify-center gap-2 min-h-28 px-4 py-5 rounded-md border border-dashed border-line-strong text-center text-xs cursor-pointer hover:bg-sunken/60 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
            >
              <IconSheet size={24} className="text-muted" />
              <span className="font-semibold">
                <bdi>{fileName || t("import.choose")}</bdi>
              </span>
              <span className="text-2xs text-muted">{t(fileName ? "import.chooseOther" : "import.chooseHint")}</span>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,.xlsx,text/csv"
                onChange={(e) => onFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
            {problem && (
              <p role="alert" className="text-xs text-danger bg-danger-soft rounded-sm px-4 py-3 mt-3">
                {problem}
              </p>
            )}
            {pending && !preview && <p className="text-2xs text-faint mt-3">{t("audit.loading")}</p>}
          </li>
        </ol>
      </SettingsSection>

      {preview && (
        <Card>
          <CardHeader
            title={t("import.step3")}
            meta={t("import.rows", { n: preview.results.length })}
            action={
              preview.ok ? (
                <Button variant="primary" onClick={confirm} disabled={pending}>
                  {t("import.run", { n: preview.count })}
                </Button>
              ) : undefined
            }
          />
          <div className="p-4">
            {preview.ok ? (
              <p className="text-xs">
                <Badge tone="success">{t("import.allValid")}</Badge>
              </p>
            ) : (
              <>
                <p className="text-xs mb-3">
                  <Badge tone="danger">{t("import.invalid", { n: bad.length })}</Badge>{" "}
                  <span className="text-muted">{t("import.fixHint")}</span>
                </p>
                <div className="divide-y divide-line border border-line rounded-sm">
                  {bad.slice(0, 100).map((r) => (
                    <div key={r.line} className="px-3 py-2 text-xs">
                      <div className="flex gap-3">
                        <span className="text-faint">
                          {t("import.line")} <Num>{r.line}</Num>
                        </span>
                        <span className="font-medium">
                          <Num>{r.label || "—"}</Num>
                        </span>
                      </div>
                      <ul className="mt-1 text-2xs text-danger">
                        {r.errors.map((e, i) => (
                          <li key={i}>
                            <bdi>{columnName(e.field, locale)}</bdi>: {t(`import.err.${e.code}` as MessageKey)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {bad.length > 100 && (
                    <p className="px-3 py-2 text-2xs text-muted">{t("import.more", { n: bad.length - 100 })}</p>
                  )}
                </div>
              </>
            )}
          </div>
        </Card>
      )}
    </>
  );
}
