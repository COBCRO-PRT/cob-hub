-- Jornada fase 1 (spec 2026-12-02). Idempotente. Aplicar à mão com o ok do Matheus; nunca db push.
alter table public.placar_pedidos
  add column if not exists service_from date,
  add column if not exists service_to date,
  add column if not exists wanted_kind text not null default 'result';
do $$ begin
  alter table public.placar_pedidos add constraint placar_pedidos_wanted_kind_check check (wanted_kind in ('result', 'business'));
exception when duplicate_object then null; end $$;

alter table public.placar_clients add column if not exists sale_unit text not null default '';

create table if not exists public.placar_outcomes (
  id text primary key,
  client text not null references public.placar_clients (id) on update cascade on delete restrict,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  leads_total integer check (leads_total >= 0),
  off_profile integer not null default 0 check (off_profile >= 0),
  no_reply integer not null default 0 check (no_reply >= 0),
  not_reached_sales integer not null default 0 check (not_reached_sales >= 0),
  quote_sent integer not null default 0 check (quote_sent >= 0),
  too_expensive integer not null default 0 check (too_expensive >= 0),
  negotiating integer not null default 0 check (negotiating >= 0),
  closed integer not null default 0 check (closed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not_reached_sales <= no_reply)
);
alter table public.placar_outcomes enable row level security; -- sem policy: só service role
revoke all on table public.placar_outcomes from anon, authenticated;
