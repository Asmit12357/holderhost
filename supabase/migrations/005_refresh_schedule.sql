alter table public.projects add column refresh_schedule text not null default 'manual'
  check (refresh_schedule in ('manual', 'daily'));
create index projects_daily_schedule on public.projects(id) where refresh_schedule = 'daily';
