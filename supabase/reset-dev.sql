-- HomeBite · DEVELOPMENT ONLY · wipe the HomeBite tables, functions and types so the marketplace migrations
-- can be run fresh. Never run this on production. Sign-in accounts (auth.users) are kept.
-- Order: run this file, then migrations 001 → 005, then seed.sql.
do $$
declare r record;
begin
  -- scheduled job
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'homebite-due-jobs';
  end if;
  -- realtime publication entries
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    for r in select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' loop
      execute format('alter publication supabase_realtime drop table %I.%I', r.schemaname, r.tablename);
    end loop;
  end if;
  -- tables, functions, types, sequences in public (only ours: Supabase keeps nothing of its own here)
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('drop table if exists public.%I cascade', r.tablename);
  end loop;
  for r in select p.oid::regprocedure as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('drop function if exists %s cascade', r.fn);
  end loop;
  for r in select t.typname from pg_type t join pg_namespace n on n.oid = t.typnamespace
           where n.nspname = 'public' and t.typtype = 'e' loop
    execute format('drop type if exists public.%I cascade', r.typname);
  end loop;
  for r in select sequencename from pg_sequences where schemaname = 'public' loop
    execute format('drop sequence if exists public.%I cascade', r.sequencename);
  end loop;
end $$;
drop schema if exists internal cascade;
