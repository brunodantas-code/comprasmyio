import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Reserva o espaço de uma ação ausente para os ícones da coluna Ações ficarem na mesma posição entre as linhas. */
export function ActionSlot({ present, children }: { present: boolean; children: ReactNode }) {
  return <span className={cn("inline-flex shrink-0", !present && "invisible")} aria-hidden={!present || undefined}>{children}</span>;
}
