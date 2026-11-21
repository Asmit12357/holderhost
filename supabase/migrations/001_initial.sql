create extension if not exists pgcrypto;
create table public.projects (
 id uuid primary key default gen_random_uuid(), slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null, logo_url text, type text not null check (type in ('nft','token')), address text not null,
 exclude_list text[] not null default '{}', eligibility_text text not null default 'Eligible when this address holds a positive counted balance in the latest snapshot.',
 created_at timestamptz not null default now()
);
create table public.snapshots (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects on delete cascade,
 slot bigint not null, taken_at timestamptz not null default now(), holder_count integer not null,
 total_counted text not null, csv_path text, json_path text,
 status text not null default 'building' check(status in ('building','complete','failed')),
 rarity jsonb not null default '[]', decimals integer not null default 0, end_slot bigint,
 credits integer not null default 0, request_count integer not null default 0
);
create index on public.snapshots(project_id,taken_at desc) where status='complete';
create table public.holders (
 snapshot_id uuid not null references public.snapshots on delete cascade, wallet text not null,
 amount text not null, pct numeric not null check(pct>=0 and pct<=100), rank integer not null,
 primary key(snapshot_id,wallet)
);
create index on public.holders(snapshot_id,rank);
alter table public.projects enable row level security;
alter table public.snapshots enable row level security;
alter table public.holders enable row level security;
-- No anonymous policies. All reads go through server-only application code.
insert into storage.buckets(id,name,public) values('snapshots','snapshots',false) on conflict do nothing;
