-- New Supabase projects may not grant Data API access to newly created tables.
-- The server key bypasses RLS but still needs PostgreSQL table privileges.
grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.projects,
  public.snapshots,
  public.holders,
  public.snapshot_runs,
  public.rate_limits,
  public.snapshot_locks
to service_role;
-- RLS and the absence of anonymous policies remain unchanged.
