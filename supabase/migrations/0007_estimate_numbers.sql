-- Estimate numbers carry the year and month and restart every month: 2611-0001, 2611-0002, ...
-- (The old plain numbers repeated after the 2026 restart; the prefix makes every new number unique.)
create table doc_sequences (
  kind    txn_kind not null,
  period  text not null,
  next_no integer not null,
  primary key (kind, period)
);
alter table doc_sequences enable row level security;

create or replace function next_period_number(k txn_kind, p text) returns text
language plpgsql set search_path = public as $$
declare n integer;
begin
  insert into doc_sequences (kind, period, next_no) values (k, p, 2)
  on conflict (kind, period) do update set next_no = doc_sequences.next_no + 1
  returning next_no - 1 into n;
  return p || '-' || lpad(n::text, 4, '0');
end $$;

revoke execute on function next_period_number(txn_kind, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke execute on function next_period_number(txn_kind, text) from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke execute on function next_period_number(txn_kind, text) from authenticated; end if;
end $$;
