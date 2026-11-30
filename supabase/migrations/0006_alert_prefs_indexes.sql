-- Which Home-screen warnings each person has hidden, and until when.
create table alert_prefs (
  user_id      text not null,
  key          text not null,
  hidden_until date not null,
  primary key (user_id, key)
);
alter table alert_prefs enable row level security;

-- Indexes on foreign keys that had none (flagged by the database advisor).
create index if not exists items_category_idx on items (category_id);
create index if not exists rates_item_idx on party_item_rates (item_id);
create index if not exists reminders_party_idx on reminders (party_id);
create index if not exists txn_category_idx on transactions (category_id);
