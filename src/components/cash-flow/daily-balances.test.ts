import { describe, expect, it } from 'vitest';
import { dailyClosingBalances } from './daily-balances';
const account = { id: 'bs2', opening_balance: 100, opening_balance_date: '2026-11-01' };
describe('saldo consolidado diário', () => {
  it('inclui saldo inicial e fecha cada dia com entradas e saídas originais', () => {
    const result = dailyClosingBalances([account], [
      { bank_account_id: 'bs2', posted_at: '2026-11-02', amount: -20 },
      { bank_account_id: 'bs2', posted_at: '2026-11-01', amount: 10 },
      { bank_account_id: 'bs2', posted_at: '2026-11-02', amount: -0.5 },
      { bank_account_id: 'bs2', posted_at: '2026-11-02', amount: -0.5 },
    ]);
    expect(result.get('2026-11-01')).toBe(110);
    expect(result.get('2026-11-02')).toBe(89);
  });
  it('consolida contas sem contar movimentos anteriores ao saldo inicial', () => {
    const result = dailyClosingBalances([account, { id: 'other', opening_balance: 50, opening_balance_date: '2026-11-02' }], [
      { bank_account_id: 'bs2', posted_at: '2026-10-31', amount: -999 },
      { bank_account_id: 'bs2', posted_at: '2026-11-02', amount: -10 },
      { bank_account_id: 'other', posted_at: '2026-11-02', amount: 20 },
    ]);
    expect(result.get('2026-11-01')).toBe(100);
    expect(result.get('2026-11-02')).toBe(160);
  });
});
