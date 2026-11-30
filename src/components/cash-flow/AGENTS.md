- Finance payment_stage is separate from reconciliation status; transitions only via cash_flow_* RPCs so schedulers never release their own payments.
- Finance De-Para (cash_flow_classification_rules) fills only empty accounts: DB trigger on import + cash_flow_apply_rules; amount-range rules beat generic ones and ties stay manual. Keep classification-rules.ts in sync with cash_flow_rule_account.
- Caixa and Conciliação reuse transaction classification and manual matching controls; account classification never creates a payable or marks a movement reconciled.
- Loose transactions carry optional cost-center/project/client allocation; project selection inherits its client, and empty batch fields preserve existing values.
- Caixa, Contas a pagar, Liquidação e Conciliação share FinanceFullscreenButton/useFinanceFullscreen at the title's upper-right; expanded tables remove the bottom cap, and Conciliação keeps its toolbar and column headers fixed during vertical scrolling.
- Caixa groups only identical fee descriptions on the same date and bank account for display; the group shows count/total and expands to original transactions, preserving IDs, values, classification, reconciliation and batch actions.

- Finance transaction rule shortcuts reuse the De-Para editor; exact amounts persist as equal inclusive bounds so existing database matching remains authoritative.

- Daily closing headers use daily-balances on original authorized movements and opening balances, never fee totals or filtered rows, to avoid double counting and misleading subtotals.
