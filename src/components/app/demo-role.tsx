"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { DEMO_ROLES } from "@/lib/demo";
import { useMember } from "@/components/app/member-context";
import { Choice } from "@/components/ui/choice";
import { switchDemoRole } from "@/app/actions/demo";

/** Showcase copy only: browse as each role, to see what it can and cannot do. */
export function DemoRole() {
  const t = useT();
  const router = useRouter();
  const member = useMember();
  const [pending, startTransition] = useTransition();

  return (
    <Choice<string>
      label={t("demo.role")}
      value={member.role}
      disabled={pending}
      onChange={(role) => {
        if (role === member.role) return;
        startTransition(async () => {
          await switchDemoRole(role);
          router.refresh();
        });
      }}
      options={DEMO_ROLES.map((role) => ({ value: role, label: t(`role.${role}` as MessageKey) }))}
    />
  );
}
