-- Pin the search path of our function, and close Supabase's own helper function to the public API.
alter function next_doc_number(txn_kind) set search_path = public;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public;
    if exists (select 1 from pg_roles where rolname = 'anon') then
      revoke execute on function public.rls_auto_enable() from anon;
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      revoke execute on function public.rls_auto_enable() from authenticated;
    end if;
  end if;
end $$;
