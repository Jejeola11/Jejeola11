-- Run after the portfolio reader and writer have been released.
lock table public.client_portfolios in share row exclusive mode;

insert into public.client_portfolios(user_id, revision, data)
select u.id, 1, (
  select jsonb_object_agg(entry.key, entry.value)
  from jsonb_each(u.raw_user_meta_data) as entry
  where entry.key in ('client_portfolio_projects', 'client_portfolio_overrides', 'client_portfolio_hidden')
    and entry.value <> 'null'::jsonb
)
from auth.users u
where exists (
  select 1 from jsonb_each(u.raw_user_meta_data) as entry
  where entry.key in ('client_portfolio_projects', 'client_portfolio_overrides', 'client_portfolio_hidden')
    and entry.value <> 'null'::jsonb
)
on conflict (user_id) do nothing;

update auth.users
set raw_user_meta_data = raw_user_meta_data - array['client_portfolio_projects', 'client_portfolio_overrides', 'client_portfolio_hidden']
where raw_user_meta_data ?| array['client_portfolio_projects', 'client_portfolio_overrides', 'client_portfolio_hidden']
  and exists (select 1 from public.client_portfolios where user_id=auth.users.id);
