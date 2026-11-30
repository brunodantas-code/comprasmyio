export type SettlementPayable = { id: string; approval_number: string | null; item_name: string; amount: number; due_date: string | null; status: string; payment_stage: string; scheduled_date: string | null; scheduled_bank_account_id: string | null; scheduled_by: string | null; schedule_note: string | null; release_comment: string | null; released_at: string | null; paid_at: string | null };
export type BankMovement = { id: string; posted_at: string; amount: number; description: string; reconciliation_status: string; bank_account_id: string };

export function stageLabel(p: Pick<SettlementPayable, "status" | "payment_stage">) {
  if (p.status === "conciliado") return "Conciliado";
  if (p.status === "parcialmente_conciliado") return "Parcialmente conciliado";
  return ({ aberto: "A agendar", aguardando_liberacao: "Aguardando liberação", liberado: "Liberado para pagar", rejeitado: "Recusado", pago: "Pago" } as Record<string, string>)[p.payment_stage] ?? p.payment_stage;
}

const DAY = 86_400_000;
const dayDiff = (a: string, b: string) => Math.abs(new Date(`${a.slice(0, 10)}T12:00:00`).getTime() - new Date(`${b.slice(0, 10)}T12:00:00`).getTime()) / DAY;

/** Sugere, para uma saída do extrato, contas a pagar de mesmo valor (centavos) com data de referência até `windowDays` dias, mais próximas primeiro. */
export function suggestMatches(movement: BankMovement, payables: SettlementPayable[], windowDays = 7) {
  if (movement.amount >= 0) return [];
  const cents = Math.round(Math.abs(movement.amount) * 100);
  return payables
    .filter((p) => !["conciliado", "cancelado"].includes(p.status) && Math.round(Number(p.amount) * 100) === cents)
    .map((p) => ({ payable: p, distance: dayDiff(movement.posted_at, p.paid_at ?? p.scheduled_date ?? p.due_date ?? movement.posted_at) }))
    .filter((m) => m.distance <= windowDays)
    .sort((a, b) => a.distance - b.distance)
    .map((m) => m.payable);
}
