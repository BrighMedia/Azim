-- SS Tradings ERP: core schema.
-- Design rules:
--   * Stock and party balances are DERIVED from transactions (views below), never stored,
--     so they cannot drift the way Vyapar's stored quantities did.
--   * All tables have RLS enabled with NO policies: the public Supabase API (anon key)
--     can read nothing. The app talks to Postgres from the server only.

-- pg_trgm lives in the "extensions" schema (Supabase convention); make it visible while this file runs.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
set search_path = public, extensions;

create type txn_kind as enum (
  'sale', 'purchase', 'payment_in', 'payment_out',
  'sale_return', 'purchase_return', 'purchase_order', 'estimate',
  'opening_balance', 'expense'
);

create table app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table staff (
  user_id    uuid primary key,              -- auth.users.id
  name       text not null,
  role       text not null default 'billing' check (role in ('owner', 'billing')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table item_categories (
  id   bigint generated always as identity primary key,
  name text not null unique
);

create table items (
  id             bigint generated always as identity primary key,
  legacy_id      integer unique,
  name           text not null,
  code           text,
  category_id    bigint references item_categories(id),
  unit           text not null default 'Pcs',
  sale_price     numeric(14,2) not null default 0,
  purchase_price numeric(14,2) not null default 0,
  min_stock      numeric(14,3) not null default 0,
  item_type      text not null default 'product' check (item_type in ('product', 'service')),
  active         boolean not null default true,
  note           text,
  created_at     timestamptz not null default now()
);
create index items_name_trgm on items using gin (name gin_trgm_ops);

create table parties (
  id               bigint generated always as identity primary key,
  legacy_id        integer unique,
  name             text not null,
  phone            text,
  email            text,
  address          text,
  shipping_address text,
  gstin            text,
  state            text,
  group_name       text,
  credit_limit     numeric(14,2),
  note             text,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);
create index parties_name_trgm on parties using gin (name gin_trgm_ops);

create table party_item_rates (
  party_id      bigint not null references parties(id) on delete cascade,
  item_id       bigint not null references items(id) on delete cascade,
  sale_rate     numeric(14,2),
  purchase_rate numeric(14,2),
  updated_at    timestamptz not null default now(),
  primary key (party_id, item_id)
);

create table expense_categories (
  id        bigint generated always as identity primary key,
  legacy_id integer unique,
  name      text not null unique
);

create table transactions (
  id            bigint generated always as identity primary key,
  legacy_id     integer unique,
  kind          txn_kind not null,
  number        text,
  txn_date      date not null,
  party_id      bigint references parties(id),
  category_id   bigint references expense_categories(id),
  total         numeric(14,2) not null default 0,   -- invoice value, or amount for payments/expenses
  paid          numeric(14,2) not null default 0,   -- money exchanged at the time of the transaction
  balance       numeric(14,2) not null default 0,   -- part left on the party's account
  discount      numeric(14,2) not null default 0,   -- discount given on a payment
  extra_charge  numeric(14,2) not null default 0,   -- Coolie / loading
  extra_name    text,
  round_off     numeric(14,2) not null default 0,
  note          text,
  status        text not null default 'active' check (status in ('active', 'cancelled', 'open', 'closed')),
  created_by    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index txn_kind_date on transactions (kind, txn_date desc, id desc);
create index txn_party on transactions (party_id, txn_date);
create index txn_date_idx on transactions (txn_date);

create table txn_lines (
  id        bigint generated always as identity primary key,
  txn_id    bigint not null references transactions(id) on delete cascade,
  position  integer not null default 0,
  item_id   bigint not null references items(id),
  qty       numeric(14,3) not null,
  free_qty  numeric(14,3) not null default 0,
  unit      text,
  rate      numeric(14,2) not null,
  discount  numeric(14,2) not null default 0,
  amount    numeric(14,2) not null,
  note      text
);
create index lines_txn on txn_lines (txn_id);
create index lines_item on txn_lines (item_id);

create table txn_payments (
  id        bigint generated always as identity primary key,
  txn_id    bigint not null references transactions(id) on delete cascade,
  mode      text not null check (mode in ('cash', 'upi', 'cheque')),
  amount    numeric(14,2) not null,
  reference text
);
create index pay_txn on txn_payments (txn_id);

create table stock_adjustments (
  id         bigint generated always as identity primary key,
  legacy_id  integer unique,
  item_id    bigint not null references items(id),
  adj_date   date not null,
  qty        numeric(14,3) not null,               -- signed: + adds stock, - removes
  kind       text not null check (kind in ('opening', 'add', 'reduce', 'count')),
  unit_cost  numeric(14,2),
  note       text,
  created_by text,
  created_at timestamptz not null default now()
);
create index adj_item on stock_adjustments (item_id);

create table cash_adjustments (
  id        bigint generated always as identity primary key,
  adj_date  date not null,
  amount    numeric(14,2) not null,                -- signed
  note      text,
  created_at timestamptz not null default now()
);

create table day_closes (
  close_date     date primary key,
  expected_cash  numeric(14,2) not null,
  counted_cash   numeric(14,2) not null,
  expected_upi   numeric(14,2) not null,
  counted_upi    numeric(14,2) not null,
  note           text,
  closed_by      text,
  closed_at      timestamptz not null default now()
);

create table reminders (
  id        bigint generated always as identity primary key,
  party_id  bigint not null references parties(id) on delete cascade,
  amount    numeric(14,2) not null,
  channel   text not null default 'whatsapp',
  sent_by   text,
  sent_at   timestamptz not null default now()
);

create table doc_counters (
  kind    txn_kind primary key,
  prefix  text not null default '',
  next_no integer not null
);

create table audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor     text,
  action    text not null,
  entity    text,
  entity_id text,
  detail    jsonb
);
create index audit_at on audit_log (at desc);

-- Next document number, safe under concurrent billing.
create function next_doc_number(k txn_kind) returns text language plpgsql as $$
declare n integer; p text;
begin
  update doc_counters set next_no = next_no + 1 where kind = k returning next_no - 1, prefix into n, p;
  if n is null then
    insert into doc_counters(kind, next_no) values (k, 2) returning 1, '' into n, p;
  end if;
  return p || n::text;
end $$;

-- Effect of each transaction on the party's account.
-- Positive = the party owes us more. This reproduces Vyapar's party balances to the paisa.
create view v_ledger as
select t.id as txn_id, t.party_id, t.txn_date, t.kind, t.number, t.note,
  case t.kind
    when 'sale'            then  t.balance
    when 'purchase'        then -t.balance
    when 'payment_in'      then -(t.paid + t.discount)
    when 'payment_out'     then  (t.paid + t.discount)
    when 'sale_return'     then -t.balance
    when 'purchase_return' then  t.balance
    when 'opening_balance' then  t.balance
    else 0
  end as effect
from transactions t
where t.party_id is not null and t.status <> 'cancelled';

create view v_party_balance as
select p.id as party_id, coalesce(sum(l.effect), 0)::numeric(14,2) as balance
from parties p left join v_ledger l on l.party_id = p.id
group by p.id;

-- Every unit of stock that moved, from bills and from manual adjustments.
create view v_stock_movements as
select l.item_id, t.txn_date as mdate,
  case t.kind
    when 'purchase'        then  (l.qty + l.free_qty)
    when 'sale_return'     then  (l.qty + l.free_qty)
    when 'sale'            then -(l.qty + l.free_qty)
    when 'purchase_return' then -(l.qty + l.free_qty)
  end as qty,
  t.kind::text as source, t.id as txn_id, null::bigint as adj_id, t.number as ref
from txn_lines l join transactions t on t.id = l.txn_id
where t.kind in ('purchase', 'sale_return', 'sale', 'purchase_return') and t.status <> 'cancelled'
union all
select a.item_id, a.adj_date, a.qty, a.kind, null, a.id, a.note from stock_adjustments a;

create view v_item_stock as
select i.id as item_id, coalesce(sum(m.qty), 0)::numeric(14,3) as stock
from items i left join v_stock_movements m on m.item_id = i.id
group by i.id;

-- Money that physically moved, by mode. Positive = money in.
create view v_money as
select t.txn_date, p.mode, t.kind::text as kind, t.id as txn_id,
  case when t.kind in ('sale', 'payment_in', 'purchase_return') then p.amount else -p.amount end as amount
from txn_payments p join transactions t on t.id = p.txn_id
where t.status <> 'cancelled'
  and t.kind in ('sale', 'payment_in', 'purchase_return', 'purchase', 'payment_out', 'sale_return', 'expense');

-- Lock everything down: no policies means the public API sees nothing.
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;
