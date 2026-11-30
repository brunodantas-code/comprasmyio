export type CashFeeTransaction = {
  id: string;
  posted_at: string;
  bank_account_id: string;
  description: string;
  amount: number;
};

export type CashFeeGroup<T extends CashFeeTransaction> = {
  kind: "feeGroup";
  id: string;
  posted_at: string;
  bank_account_id: string;
  transactions: T[];
  total: number;
};

export type CashDisplayRow<T extends CashFeeTransaction> =
  | { kind: "transaction"; transaction: T }
  | CashFeeGroup<T>;

export function isBankFee(description: string) {
  return /(^|\s)TARIFA(\s|$)/i.test(description.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

/** Display-only grouping: original transactions keep their IDs, values and actions. */
export function groupCashFees<T extends CashFeeTransaction>(rows: readonly T[]): CashDisplayRow<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!isBankFee(row.description)) continue;
    const key = `${row.posted_at}|${row.bank_account_id}|${row.description.trim().toLocaleLowerCase("pt-BR")}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const emitted = new Set<string>();
  const result: CashDisplayRow<T>[] = [];
  for (const row of rows) {
    if (!isBankFee(row.description)) {
      result.push({ kind: "transaction", transaction: row });
      continue;
    }
    const key = `${row.posted_at}|${row.bank_account_id}|${row.description.trim().toLocaleLowerCase("pt-BR")}`;
    if (emitted.has(key)) continue;
    emitted.add(key);
    const transactions = groups.get(key) ?? [row];
    if (transactions.length === 1) {
      result.push({ kind: "transaction", transaction: row });
      continue;
    }
    result.push({
      kind: "feeGroup",
      id: `fees|${key}`,
      posted_at: row.posted_at,
      bank_account_id: row.bank_account_id,
      transactions,
      total: transactions.reduce((sum, item) => sum + Number(item.amount), 0),
    });
  }
  return result;
}
