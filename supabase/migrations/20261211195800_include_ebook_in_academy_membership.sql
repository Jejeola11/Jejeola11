create or replace view public.academy_entitlements with (security_invoker = true) as
  select user_id, module_key from public.module_unlocks
  union
  select period.user_id, keys.module_key
  from public.academy_membership_periods period
  cross join (
    select module_key from (values ('design'), ('video'), ('landing'), ('money'),
      ('ai-influencer-course'), ('ai-video-client-challenge'), ('ai-video-business-guide')) direct(module_key)
    union all select 'flyer-m' || n from generate_series(1,6) n
    union all select 'aiv-m' || n from generate_series(1,16) n
    union all select case n when 3 then 'web-m3-current' else 'web-m' || n end from generate_series(1,10) n
  ) keys
  where period.starts_at <= now() and now() < period.ends_at;
