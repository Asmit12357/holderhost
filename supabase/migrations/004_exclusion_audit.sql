alter table public.projects add column is_sample boolean not null default false;
alter table public.projects add column exclusion_labels jsonb not null default '{}';
alter table public.projects add column update_schedule text;
alter table public.snapshots add column exclusions jsonb not null default '[]';
