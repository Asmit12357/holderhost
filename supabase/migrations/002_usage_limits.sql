alter table public.projects add column last_error text;
create table public.rate_limits(key text primary key, hits integer not null, expires_at timestamptz not null);
create table public.snapshot_locks(project_id uuid primary key references public.projects on delete cascade, token uuid not null, expires_at timestamptz not null);
create table public.snapshot_runs(id uuid primary key default gen_random_uuid(),project_id uuid references public.projects on delete cascade,kind text not null,status text not null default 'running',credits integer not null default 0,requests integer not null default 0,error text,started_at timestamptz not null default now(),finished_at timestamptz);
alter table public.rate_limits enable row level security;
alter table public.snapshot_locks enable row level security;
alter table public.snapshot_runs enable row level security;
create function public.take_rate_limit(p_key text,p_limit integer,p_seconds integer) returns boolean language plpgsql security definer set search_path = public as $$
declare n integer;
begin
 insert into public.rate_limits as r(key,hits,expires_at) values(p_key,1,now()+make_interval(secs=>p_seconds))
 on conflict(key) do update set hits=case when r.expires_at<=now() then 1 else r.hits+1 end,
 expires_at=case when r.expires_at<=now() then now()+make_interval(secs=>p_seconds) else r.expires_at end returning hits into n;
 return n<=p_limit;
end $$;
create function public.acquire_snapshot_lock(p_project uuid,p_token uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare acquired uuid;
begin
 insert into public.snapshot_locks as l(project_id,token,expires_at) values(p_project,p_token,now()+interval '15 minutes')
 on conflict(project_id) do update set token=excluded.token,expires_at=excluded.expires_at where l.expires_at<now() returning token into acquired;
 return acquired is not null;
end $$;
revoke all on function public.take_rate_limit(text,integer,integer) from public,anon,authenticated;
revoke all on function public.acquire_snapshot_lock(uuid,uuid) from public,anon,authenticated;
grant execute on function public.take_rate_limit(text,integer,integer) to service_role;
grant execute on function public.acquire_snapshot_lock(uuid,uuid) to service_role;
