create table public.payment_quotes (
 id uuid primary key default gen_random_uuid(),
 plan text not null check (plan in ('founding','regular')),
 asset text not null check (asset in ('USDC','SOL')),
 receiver text not null, usd_cents integer not null check (usd_cents > 0),
 expected_amount_raw text not null check (expected_amount_raw ~ '^[0-9]+$'),
 sol_usd_price text, price_at timestamptz,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '30 minutes'
);
create table public.payments (
 id uuid primary key default gen_random_uuid(),
 project_name text not null check (length(project_name) between 1 and 100),
 contact text not null check (length(contact) between 1 and 100),
 plan text not null check (plan in ('founding','regular')),
 mint_or_collection text not null,
 tx_signature text not null unique,
 status text not null default 'pending' check (status in ('pending','verified','rejected')),
 created_at timestamptz not null default now(),
 quote_id uuid not null unique references public.payment_quotes(id),
 receiver text not null, asset text not null check (asset in ('USDC','SOL')),
 usd_cents integer not null, expected_amount_raw text not null,
 sol_usd_price text, price_at timestamptz, quoted_at timestamptz not null, quote_expires_at timestamptz not null,
 verification_note text not null default 'Awaiting verification.'
);
create index payments_review on public.payments(status, created_at desc);
alter table public.payment_quotes enable row level security;
alter table public.payments enable row level security;
revoke all on public.payment_quotes, public.payments from anon, authenticated;
grant select, insert, update, delete on public.payment_quotes, public.payments to service_role;

-- Reserve the first five founding places across concurrent quote requests.
create function public.reserve_payment_quote(p_plan text, p_asset text, p_receiver text, p_usd_cents integer, p_expected text, p_sol_price text, p_price_at timestamptz)
returns public.payment_quotes language plpgsql security definer set search_path = public as $$
declare result public.payment_quotes; occupied integer;
begin
 perform pg_advisory_xact_lock(684421);
 if p_plan = 'founding' then
  select count(*) into occupied from public.payment_quotes q
  where q.plan = 'founding' and (
   exists (select 1 from public.payments p where p.quote_id=q.id and p.status <> 'rejected')
   or (q.expires_at > now() and not exists (select 1 from public.payments p where p.quote_id=q.id))
  );
  if occupied >= 5 then raise exception 'Founding places are currently reserved. Choose regular setup or try later.'; end if;
 end if;
 insert into public.payment_quotes(plan,asset,receiver,usd_cents,expected_amount_raw,sol_usd_price,price_at)
 values(p_plan,p_asset,p_receiver,p_usd_cents,p_expected,p_sol_price,p_price_at) returning * into result;
 return result;
end $$;
revoke all on function public.reserve_payment_quote(text,text,text,integer,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_payment_quote(text,text,text,integer,text,text,timestamptz) to service_role;

-- A late submission cannot auto-verify a founding place after it was reassigned.
create function public.guard_founding_payment() returns trigger language plpgsql set search_path=public as $$
begin
 if new.plan='founding' and new.status='verified' and (TG_OP='INSERT' or old.status <> 'verified') then
  perform pg_advisory_xact_lock(684421);
  if (select count(*) from public.payments where plan='founding' and status='verified' and id<>new.id) >= 5 then
   new.status := 'pending'; new.verification_note := 'Founding allocation needs manual review.';
  end if;
 end if;
 return new;
end $$;
create trigger guard_founding_payment before insert or update on public.payments for each row execute function public.guard_founding_payment();
