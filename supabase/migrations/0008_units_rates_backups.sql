-- 0008: second unit per item (bag/kg), weekly rate changes with history, automatic backups.
-- Additive only: every existing bill line gets factor 1, so all balances, stock and reports stay exactly as they were.

-- An item can be billed in a second unit. alt_factor = how many stock units one alt_unit is
-- (stock in Bag, 1 Kg = 1/26 Bag -> 0.03846; stock in Kg, 1 Box = 30 Kg -> 30).
alter table items add column if not exists alt_unit text;
alter table items add column if not exists alt_factor numeric(16,8);
-- When the list price last changed. A party's remembered rate older than this no longer fills in.
alter table items add column if not exists price_updated_at timestamptz;

-- The unit a line was billed in, as a multiple of the item's stock unit. qty * factor = stock units.
alter table txn_lines add column if not exists factor numeric(16,8) not null default 1;

create or replace view v_stock_movements as
select l.item_id, t.txn_date as mdate,
  case t.kind
    when 'purchase'        then  (l.qty + l.free_qty) * l.factor
    when 'sale_return'     then  (l.qty + l.free_qty) * l.factor
    when 'sale'            then -(l.qty + l.free_qty) * l.factor
    when 'purchase_return' then -(l.qty + l.free_qty) * l.factor
  end as qty,
  t.kind::text as source, t.id as txn_id, null::bigint as adj_id, t.number as ref
from txn_lines l join transactions t on t.id = l.txn_id
where t.kind in ('purchase', 'sale_return', 'sale', 'purchase_return') and t.status <> 'cancelled'
union all
select a.item_id, a.adj_date, a.qty, a.kind, null, a.id, a.note from stock_adjustments a;
alter view v_stock_movements set (security_invoker = true);

create or replace view v_item_cost as
select i.id as item_id,
  coalesce(nullif(i.purchase_price, 0), lp.rate)::numeric(14,2) as cost,
  case when nullif(i.purchase_price, 0) is not null then null else lp.txn_date end as cost_date
from items i
left join lateral (
  select (l.rate / nullif(l.factor, 0))::numeric(14,2) as rate, t.txn_date
  from txn_lines l join transactions t on t.id = l.txn_id
  where l.item_id = i.id and t.kind = 'purchase' and t.status <> 'cancelled' and l.rate > 0
  order by t.txn_date desc, t.id desc limit 1
) lp on true;
alter view v_item_cost set (security_invoker = true);

-- Every price change, kept for good (the weekly rate list, edits in the stock list and the item panel).
create table if not exists item_price_history (
  id             bigint generated always as identity primary key,
  item_id        bigint not null references items(id),
  sale_price     numeric(14,2) not null,
  purchase_price numeric(14,2) not null,
  changed_at     timestamptz not null default now(),
  changed_by     text,
  note           text
);
create index if not exists item_price_history_item on item_price_history (item_id, changed_at desc);
insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note)
select id, sale_price, purchase_price, 'system', 'Prices when rate history started'
from items where not exists (select 1 from item_price_history h where h.item_id = items.id);

-- Automatic daily backups (the app's own copy; 30 are kept).
create table if not exists backups (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind       text not null default 'auto',
  bytes      integer not null,
  data       bytea not null
);

alter table item_price_history enable row level security;
alter table backups enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on item_price_history, backups from %I', r);
      execute format('revoke all on v_stock_movements, v_item_cost from %I', r);
    end if;
  end loop;
end $$;
