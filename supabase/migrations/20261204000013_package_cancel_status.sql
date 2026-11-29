-- HomeBite · 013 · a package can be cancelled by the customer (new status value).
-- On its own: Postgres can't use a new enum value in the same transaction that adds it (014 uses it).
alter type public.subscription_status add value if not exists 'cancelled';
