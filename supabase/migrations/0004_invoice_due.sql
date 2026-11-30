-- Which invoices are still unpaid? Vyapar never linked payments to invoices, so the amount
-- "left on account" stored on old invoices is meaningless. A party's true balance is reliable,
-- so settle oldest-first: whatever the party still owes belongs to their newest invoices.
create or replace view v_invoice_due as
select t.id as txn_id, t.party_id,
  greatest(0, least(
    t.balance,
    pb.balance - coalesce(sum(t.balance) over (
      partition by t.party_id order by t.txn_date desc, t.id desc
      rows between unbounded preceding and 1 preceding), 0)
  ))::numeric(14,2) as due
from transactions t
join v_party_balance pb on pb.party_id = t.party_id
where t.kind = 'sale' and t.status <> 'cancelled' and t.balance > 0;

alter view v_invoice_due set (security_invoker = true);
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on v_invoice_due from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on v_invoice_due from authenticated; end if;
end $$;
