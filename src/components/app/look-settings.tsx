"use client";

import { useState, useTransition } from "react";
import type { Settings } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { ACCENTS, contrastOnWhite, DEFAULT_ACCENT, readableAccent } from "@/lib/theme";
import { useT } from "@/lib/i18n/context";
import { resolveTemplate } from "@/lib/job-template";
import { updateSettings } from "@/app/actions/admin";
import { SettingsSection } from "@/components/app/settings-nav";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { IconAdjust, IconCheck } from "@/components/ui/icons";
import { JobTemplateEditor } from "@/components/app/job-template-editor";

const NAMES: MessageKey[] = [
  "look.navy",
  "look.blue",
  "look.teal",
  "look.green",
  "look.purple",
  "look.pink",
  "look.orange",
  "look.graphite",
];

/** What the owner shapes by eye: the button colour and the repair card. Each saves on its own. */
export function LookSettings({ settings }: { settings: Settings }) {
  const t = useT();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [shaping, setShaping] = useState(false);
  const saved = settings.accent ?? DEFAULT_ACCENT;
  const [custom, setCustom] = useState(saved);
  const isCustom = !(ACCENTS as readonly string[]).includes(saved);

  function choose(accent: string) {
    if (accent === saved) return;
    startTransition(async () => {
      const result = await updateSettings({ accent });
      toast(
        result.ok ? t(contrastOnWhite(accent) < 4.6 ? "look.dark" : "look.saved") : t(result.errorKey as MessageKey),
        result.ok ? undefined : "danger",
      );
    });
  }

  return (
    <>
      <SettingsSection title={t("look.title")} hint={t("look.hint")}>
        <div>
          <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label={t("look.title")}>
            {ACCENTS.map((hex, i) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={saved === hex}
                aria-label={t(NAMES[i])}
                title={t(NAMES[i])}
                disabled={pending}
                onClick={() => choose(hex)}
                style={{ backgroundColor: hex }}
                className={cn(
                  "grid place-items-center hit size-9 rounded-btn text-white transition-shadow",
                  saved === hex && "ring-2 ring-offset-2 ring-ink",
                )}
              >
                {saved === hex && <IconCheck size={18} />}
              </button>
            ))}
            <label
              className={cn(
                "inline-flex items-center gap-2 hit h-9 px-3 rounded-btn border border-line-strong/70 text-xs font-medium cursor-pointer hover:bg-sunken transition-colors",
                "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
                isCustom && "ring-2 ring-offset-2 ring-ink",
              )}
            >
              <span className="size-4 rounded-xs" style={{ backgroundColor: readableAccent(custom) }} />
              {t("look.custom")}
              <input
                type="color"
                value={custom}
                disabled={pending}
                onChange={(e) => setCustom(e.target.value)}
                className="sr-only"
              />
            </label>
            {custom !== saved && !pending && (
              <Button variant="primary" onClick={() => choose(custom)}>
                {t("action.save")}
              </Button>
            )}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title={t("template.edit")} hint={t("template.settingsHint")}>
        <Button onClick={() => setShaping(true)}>
          <IconAdjust size={16} />
          {t("action.edit")}
        </Button>
      </SettingsSection>

      <JobTemplateEditor
        open={shaping}
        onClose={() => setShaping(false)}
        template={resolveTemplate(settings.jobCard)}
      />
    </>
  );
}
