// Every table, parents before children, so a restore can insert them in this order.
export const BACKUP_TABLES = [
  "app_settings", "staff", "item_categories", "items", "item_price_history", "parties", "party_item_rates", "expense_categories",
  "transactions", "txn_lines", "txn_payments", "stock_adjustments", "cash_adjustments", "day_closes",
  "reminders", "doc_counters", "doc_sequences", "alert_prefs", "audit_log",
] as const;
