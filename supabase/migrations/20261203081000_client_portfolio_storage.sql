create table if not exists public.client_portfolios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 0,
  data jsonb not null default '{}'::jsonb
);

alter table public.client_portfolios enable row level security;
revoke all on public.client_portfolios from anon, authenticated;
grant select, insert, update, delete on public.client_portfolios to service_role;
