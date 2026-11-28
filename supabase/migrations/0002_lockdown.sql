-- Supabase publishes the "public" schema through a REST API that anyone holding the public (anon)
-- key can call. This ERP never uses that API: the app talks to Postgres from the server only.
-- So nothing in this schema may be reachable by the anon or authenticated roles.

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;

-- Views run with the caller's rights, so row level security on the tables still applies to them.
alter view v_ledger set (security_invoker = true);
alter view v_party_balance set (security_invoker = true);
alter view v_stock_movements set (security_invoker = true);
alter view v_item_stock set (security_invoker = true);
alter view v_money set (security_invoker = true);

revoke execute on function next_doc_number(txn_kind) from public;
