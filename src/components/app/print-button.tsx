"use client";

import { useT } from "@/lib/i18n/context";
import { LinkButton } from "@/components/ui/primitives";
import { IconPrint } from "@/components/ui/icons";

/** Opens the paper itself, the same page the PDF is made from, and the print window over it. */
export function PrintButton({ kind, id }: { kind: "invoice" | "purchase"; id: string }) {
  const t = useT();
  return (
    <LinkButton href={`/print/${kind}/${id}?now=1`} target="_blank" prefetch={false}>
      <IconPrint />
      {t("action.print")}
    </LinkButton>
  );
}
