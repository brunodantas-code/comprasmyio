export type ClassificationRule = { id: string; match_text: string; account_id: string; amount_min: number | null; amount_max: number | null; note: string | null; active: boolean };

/** Mesma regra do banco: texto contido na descrição (sem diferenciar maiúsculas) e valor absoluto dentro da faixa; regras com faixa de valor vencem as genéricas. */
export function matchingRules(description: string, amount: number, rules: ClassificationRule[]) {
  const text = description.toLocaleLowerCase("pt-BR"); const value = Math.abs(amount);
  const hits = rules.filter((r) => r.active && text.includes(r.match_text.trim().toLocaleLowerCase("pt-BR")) && (r.amount_min == null || value >= Number(r.amount_min)) && (r.amount_max == null || value <= Number(r.amount_max)));
  const specific = hits.filter((r) => r.amount_min != null || r.amount_max != null);
  return specific.length ? specific : hits;
}

/** Conta aplicada automaticamente: só quando as regras vencedoras apontam para uma única conta. */
export function autoAccount(description: string, amount: number, rules: ClassificationRule[]) {
  const accounts = [...new Set(matchingRules(description, amount, rules).map((r) => r.account_id))];
  return accounts.length === 1 ? accounts[0] : null;
}
