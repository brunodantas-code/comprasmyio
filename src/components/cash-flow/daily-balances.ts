type BalanceAccount = { id: string; opening_balance: number; opening_balance_date: string };
type BalanceMovement = { bank_account_id: string; posted_at: string; amount: number };

/** Closing balances use original movements, never filtered or visually grouped rows. */
export function dailyClosingBalances(accounts: readonly BalanceAccount[], movements: readonly BalanceMovement[]) {
  const events = new Map<string, number>();
  const add = (date: string, amount: number) => events.set(date, (events.get(date) ?? 0) + Math.round(Number(amount) * 100));
  const banks = new Map(accounts.map(account => [account.id, account]));
  accounts.forEach(account => add(account.opening_balance_date, account.opening_balance));
  for (const movement of movements) {
    const account = banks.get(movement.bank_account_id);
    if (account && movement.posted_at >= account.opening_balance_date) add(movement.posted_at, movement.amount);
    else if (!events.has(movement.posted_at)) events.set(movement.posted_at, 0);
  }
  let balance = 0;
  const result = new Map<string, number>();
  for (const date of [...events.keys()].sort()) {
    balance += events.get(date) ?? 0;
    result.set(date, balance / 100);
  }
  return result;
}
