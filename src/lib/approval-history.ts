/** Texto de cada linha do histórico de um approval, no padrão da linha do tempo do Code. */
export type ApprovalHistoryLog = {
  action: string;
  details: unknown;
  actor_id: string | null;
};

export type ApprovalHistoryContext = {
  nameFor: (id: string | null) => string;
  statusName: (key?: string | null) => string;
};

type ApprovalLogDetails = {
  status?: string;
  de?: string;
  para?: string;
  para_custom?: string;
  etapa?: string;
  comentario?: string | null;
  motivo_da_rejeicao?: string;
  approval?: string;
};

export function approvalHistoryText(
  log: ApprovalHistoryLog,
  { nameFor, statusName }: ApprovalHistoryContext,
): string {
  const d = (log.details ?? {}) as ApprovalLogDetails;
  const who = nameFor(log.actor_id);
  switch (log.action) {
    case "criado":
      return `Pedido criado\npor ${who}`;
    case "status_alterado":
      return `${statusName(d.de)} → ${d.para_custom || statusName(d.para)}\npor ${who}`;
    case "aprovado":
      return `Aprovado${d.etapa ? ` na etapa ${d.etapa}` : ""}${d.comentario ? `\nComentário: ${d.comentario}` : ""}\npor ${who}`;
    case "rejeitado":
      return `Rejeitado${d.etapa ? ` na etapa ${d.etapa}` : ""}\nMotivo: ${d.comentario ?? "—"}\npor ${who}`;
    case "reenviado_para_aprovacao":
      return `Reenviado para aprovação\nMotivo da rejeição: ${d.motivo_da_rejeicao ?? "—"}\npor ${who}`;
    case "approval_editado":
    case "approval_editado_supply":
      return `Approval editado${d.approval ? ` (${d.approval})` : ""}\npor ${who}`;
    case "modalidade_alterada":
      return `Modalidade alterada\npor ${who}`;
    default:
      return `${log.action}\npor ${who}`;
  }
}
