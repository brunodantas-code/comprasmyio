import { useMemo } from "react";
import { ClassificationRulesCard } from "./classification-rules-card";
import { useCashFlowAccounts } from "./chart-of-accounts-tab";
import { isPostingAccount } from "./shared";

/** Alocação De-Para do Finance: menu próprio, abaixo do Plano de Contas. */
export function ClassificationTab({ userId }: { userId: string }) {
  const { data: chartAccounts = [] } = useCashFlowAccounts();
  const postingAccounts = useMemo(() => chartAccounts.filter((item) => isPostingAccount(item, chartAccounts)), [chartAccounts]);
  return <div className="space-y-5">
    <div><h2 className="text-2xl font-bold">Alocação De-Para</h2><p className="text-sm text-muted-foreground">Fornecedores do extrato ligados ao Plano de Contas.</p></div>
    <ClassificationRulesCard accounts={postingAccounts} userId={userId} />
  </div>;
}
