export type TransactionAllocationDraft = {
  costCenterId: string;
  projectId: string;
  clientId: string;
};

export function transactionAllocationPatch(draft: TransactionAllocationDraft) {
  return {
    cost_center_id: draft.costCenterId || null,
    project_id: draft.projectId || null,
    client_id: draft.clientId || null,
  };
}

/** Empty batch fields preserve each transaction's current classification. */
export function bulkTransactionClassificationPatch(accountId: string, draft: TransactionAllocationDraft) {
  return {
    ...(accountId ? { account_id: accountId } : {}),
    ...(draft.costCenterId ? { cost_center_id: draft.costCenterId } : {}),
    ...(draft.projectId ? { project_id: draft.projectId } : {}),
    ...(draft.clientId ? { client_id: draft.clientId } : {}),
  };
}

export function clientForProject(projectId: string, projects: readonly { id: string; client_id: string | null }[]) {
  if (!projectId) return "";
  return projects.find(project => project.id === projectId)?.client_id ?? "";
}
