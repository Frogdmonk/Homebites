-- HomeBite · 004 · scheduled jobs (spec.md §20.4)
-- One cron entry every 5 minutes; run_due_jobs() reads the owner's times (IST) and runs each job once per day.
-- Hosted Supabase: pg_cron must be enabled (Dashboard → Database → Extensions → pg_cron), or this statement enables it.
create extension if not exists pg_cron;

select cron.schedule('homebite-due-jobs', '*/5 * * * *', $$ select public.run_due_jobs(); $$);
