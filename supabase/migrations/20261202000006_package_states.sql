-- HomeBite · 006 · weekly packages: new order type + states (spec.md §22)
-- Kept in its own file: Postgres can't use a newly added enum value in the same transaction that adds it.
alter type public.order_type add value if not exists 'package';             -- one day of a weekly package
alter type public.order_status add value if not exists 'awaiting_selection'; -- menu sent, customer hasn't chosen yet
alter type public.order_status add value if not exists 'skipped';            -- customer explicitly skipped the day
alter type public.order_status add value if not exists 'pending_chef';       -- no answer after the reminder → chef follows up
alter type public.order_status add value if not exists 'unconfirmed';        -- cutoff passed with no choice: not scheduled, no credit used
