-- Best-known cost of each item, used by the profit report.
-- The cost set on the item (updated automatically by every purchase entered in the app) wins;
-- otherwise the rate of its most recent purchase.
create or replace view v_item_cost as
select i.id as item_id,
  coalesce(nullif(i.purchase_price, 0), lp.rate) as cost,
  case when nullif(i.purchase_price, 0) is not null then null else lp.txn_date end as cost_date
from items i
left join lateral (
  select l.rate, t.txn_date
  from txn_lines l join transactions t on t.id = l.txn_id
  where l.item_id = i.id and t.kind = 'purchase' and t.status <> 'cancelled' and l.rate > 0
  order by t.txn_date desc, t.id desc limit 1
) lp on true;

alter view v_item_cost set (security_invoker = true);
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on v_item_cost from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on v_item_cost from authenticated; end if;
end $$;
