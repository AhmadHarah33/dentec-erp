import type { ReactNode } from "react";
import { Dot } from "@/components/ui/primitives";
import type { stockHealth } from "@/lib/stock";

/** How many are left. Only what is low or gone gets a dot: a dot on every row says nothing. */
export function StockCount({ health, children }: { health: ReturnType<typeof stockHealth>; children: ReactNode }) {
  return health === "ok" ? children : <Dot tone={health === "out" ? "danger" : "warn"}>{children}</Dot>;
}
