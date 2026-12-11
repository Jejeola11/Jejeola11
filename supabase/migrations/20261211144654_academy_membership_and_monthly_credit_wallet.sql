create table public.academy_membership_periods (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  payment_reference text not null unique references public.payments(reference),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  credits_remaining integer not null default 30 check (credits_remaining between 0 and 30)
);
create index academy_membership_user_dates on public.academy_membership_periods(user_id, ends_at desc);
alter table public.academy_membership_periods enable row level security;
revoke all on public.academy_membership_periods from public, anon, authenticated;
grant select on public.academy_membership_periods to authenticated;
grant all on public.academy_membership_periods to service_role;
create policy "Read own Academy membership" on public.academy_membership_periods
  for select to authenticated using (user_id = (select auth.uid()));

create view public.academy_entitlements with (security_invoker = true) as
  select user_id, module_key from public.module_unlocks
  union
  select period.user_id, keys.module_key
  from public.academy_membership_periods period
  cross join (
    select module_key from (values ('design'), ('video'), ('landing'), ('money'),
      ('ai-influencer-course'), ('ai-video-client-challenge')) direct(module_key)
    union all select 'flyer-m' || n from generate_series(1,6) n
    union all select 'aiv-m' || n from generate_series(1,16) n
    union all select case n when 3 then 'web-m3-current' else 'web-m' || n end from generate_series(1,10) n
  ) keys
  where period.starts_at <= now() and now() < period.ends_at;
revoke all on public.academy_entitlements from public, anon, authenticated;
grant select on public.academy_entitlements to authenticated, service_role;

create view public.fuse_credit_balances with (security_invoker = true) as
  select profile.id, profile.is_admin,
    profile.credits + coalesce((
      select period.credits_remaining from public.academy_membership_periods period
      where period.user_id=profile.id and period.starts_at<=now() and now()<period.ends_at
    ),0) as credits
  from public.profiles profile;
revoke all on public.fuse_credit_balances from public, anon, authenticated;
grant select on public.fuse_credit_balances to authenticated, service_role;

create table public.fuse_credit_debits (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  period_id bigint references public.academy_membership_periods(id) on delete set null,
  monthly_used integer not null check (monthly_used >= 0),
  paid_used integer not null check (paid_used >= 0),
  monthly_refunded integer not null default 0 check (monthly_refunded between 0 and monthly_used),
  paid_refunded integer not null default 0 check (paid_refunded between 0 and paid_used),
  created_at timestamptz not null default now()
);
create table public.fuse_credit_refunds (
  debit_id uuid not null references public.fuse_credit_debits(id) on delete cascade,
  refund_key text not null,
  primary key(debit_id,refund_key)
);
alter table public.fuse_credit_debits enable row level security;
alter table public.fuse_credit_refunds enable row level security;
revoke all on public.fuse_credit_debits, public.fuse_credit_refunds from public, anon, authenticated;
grant all on public.fuse_credit_debits, public.fuse_credit_refunds to service_role;
alter table public.jobs add column credit_debit_id uuid references public.fuse_credit_debits(id) on delete set null;

create function public.fulfill_academy_membership(p_user_id uuid,p_reference text,p_raw jsonb)
returns table(processed boolean, payment_status text)
language plpgsql security invoker set search_path = public, pg_temp as $$
declare receipt_id bigint; period_start timestamptz;
begin
  if p_user_id is null or coalesce(trim(p_reference),'')='' or
     p_raw->>'reference' is distinct from p_reference or
     p_raw->>'status' is distinct from 'success' or
     p_raw->>'currency' is distinct from 'NGN' or p_raw->>'amount' is distinct from '750000' or
     p_raw #>> '{metadata,pack}' is distinct from 'academy-membership' or
     p_raw #>> '{metadata,user_id}' is distinct from p_user_id::text or
     p_raw #>> '{metadata,amount_naira}' is distinct from '7500' then
    raise exception 'Invalid Academy membership payment';
  end if;
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'No Fuse profile'; end if;
  insert into public.payments(user_id,reference,amount_naira,pack,credits_added,status,raw)
    values(p_user_id,p_reference,7500,'academy-membership',30,'success',p_raw)
    on conflict(reference) do nothing returning id into receipt_id;
  if receipt_id is null then
    return query select false,p.status from public.payments p
      where p.reference=p_reference and p.user_id=p_user_id and p.pack='academy-membership';
    if not found then raise exception 'Academy membership reference mismatch'; end if;
    return;
  end if;
  select greatest(now(),max(ends_at)) into period_start
  from public.academy_membership_periods where user_id=p_user_id;
  insert into public.academy_membership_periods(user_id,payment_reference,starts_at,ends_at)
    values(p_user_id,p_reference,period_start,period_start+interval '720 hours');
  insert into public.transactions(user_id,delta,reason,meta)
    values(p_user_id,30,'academy-membership',jsonb_build_object('reference',p_reference,'starts_at',period_start));
  return query values (true,'success'::text);
end;
$$;

create function public.spend_fuse_credits(uid uuid, amount integer, debit_id uuid, use_monthly boolean default true)
returns integer language plpgsql security invoker set search_path = public, pg_temp as $$
declare paid integer; is_admin_user boolean; period_key bigint; monthly integer:=0; taken integer; previous record;
begin
  if uid is null or amount is null or amount<0 then raise exception 'Invalid credit charge'; end if;
  select p.credits,coalesce(p.is_admin,false) into paid,is_admin_user from public.profiles p where id=uid for update;
  if not found then return null; end if;
  if use_monthly then
    select id,credits_remaining into period_key,monthly from public.academy_membership_periods
    where user_id=uid and starts_at<=now() and now()<ends_at;
    monthly:=coalesce(monthly,0);
  end if;
  if debit_id is not null then
    select * into previous from public.fuse_credit_debits where id=debit_id;
    if found then
      if previous.user_id<>uid or (not is_admin_user and previous.monthly_used+previous.paid_used<>amount) then
        raise exception 'Credit charge reference mismatch';
      end if;
      return paid+monthly;
    end if;
  end if;
  if not is_admin_user and paid+monthly<amount then return null; end if;
  if is_admin_user then
    if debit_id is not null then
      insert into public.fuse_credit_debits(id,user_id,monthly_used,paid_used) values(debit_id,uid,0,0);
    end if;
    return paid+monthly;
  end if;
  taken:=least(monthly,amount);
  if taken>0 then
    update public.academy_membership_periods set credits_remaining=credits_remaining-taken where id=period_key;
  end if;
  if amount>taken then
    update public.profiles set credits=credits-(amount-taken) where id=uid;
  end if;
  if debit_id is not null then
    insert into public.fuse_credit_debits(id,user_id,period_id,monthly_used,paid_used)
      values(debit_id,uid,period_key,taken,amount-taken);
  end if;
  insert into public.transactions(user_id,delta,reason,meta)
    values(uid,-amount,'generation',jsonb_build_object('credit_debit_id',debit_id,'monthly_used',taken));
  return paid+monthly-amount;
end;
$$;

create function public.refund_fuse_credits(uid uuid, debit_id uuid, amount integer, reason_key text)
returns integer language plpgsql security invoker set search_path = public, pg_temp as $$
declare debit public.fuse_credit_debits; paid_back integer; monthly_back integer; applied_monthly integer:=0; refund_added uuid;
begin
  if uid is null or debit_id is null or amount is null or amount<0 or coalesce(reason_key,'')='' then
    raise exception 'Invalid credit refund';
  end if;
  perform 1 from public.profiles where id=uid for update;
  select * into debit from public.fuse_credit_debits where id=debit_id and user_id=uid;
  if not found then raise exception 'Credit charge not found'; end if;
  insert into public.fuse_credit_refunds(debit_id,refund_key) values(debit_id,reason_key)
    on conflict do nothing returning fuse_credit_refunds.debit_id into refund_added;
  if refund_added is null then return 0; end if;
  paid_back:=least(amount,debit.paid_used-debit.paid_refunded);
  monthly_back:=least(amount-paid_back,debit.monthly_used-debit.monthly_refunded);
  if paid_back>0 then
    update public.profiles set credits=credits+paid_back where id=uid;
  end if;
  if monthly_back>0 then
    update public.academy_membership_periods set credits_remaining=credits_remaining+monthly_back
      where id=debit.period_id and now()<ends_at;
    if found then applied_monthly:=monthly_back; end if;
  end if;
  update public.fuse_credit_debits set paid_refunded=paid_refunded+paid_back,
    monthly_refunded=monthly_refunded+monthly_back where id=debit_id;
  if paid_back+applied_monthly>0 then
    insert into public.transactions(user_id,delta,reason,meta) values(uid,paid_back+applied_monthly,'refund',
      jsonb_build_object('credit_debit_id',debit_id,'monthly_refunded',applied_monthly));
  end if;
  return paid_back+applied_monthly;
end;
$$;

revoke all on function public.fulfill_academy_membership(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.spend_fuse_credits(uuid,integer,uuid,boolean) from public, anon, authenticated;
revoke all on function public.refund_fuse_credits(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.fulfill_academy_membership(uuid,text,jsonb),
  public.spend_fuse_credits(uuid,integer,uuid,boolean),
  public.refund_fuse_credits(uuid,uuid,integer,text) to service_role;

alter table public.avatar_videos add column credit_debit_id uuid references public.fuse_credit_debits(id) on delete set null;
alter table public.client_agent_jobs add column credit_debit_id uuid references public.fuse_credit_debits(id) on delete set null;
CREATE OR REPLACE FUNCTION public.higgsfield_reserve_job(p_request_id text, p_user_id uuid, p_credits integer)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare j public.jobs%rowtype; b integer; adm boolean; debit uuid:=gen_random_uuid();
begin
 if p_credits<=0 or (p_request_id not like 'hf:%' and p_request_id not like 'scene-pilot:%') then raise exception 'Invalid reservation'; end if;
 select * into j from public.jobs where request_id=p_request_id and user_id=p_user_id for update;
 if not found or j.status<>'processing' or coalesce(j.meta->>'provider','') not in ('higgsfield','wavespeed-magi-scene-pilot') then raise exception 'Job not found'; end if;
 if coalesce((j.meta->>'reserved')::boolean,false) then return (select credits from public.fuse_credit_balances where id=p_user_id); end if;
 select coalesce(is_admin,false) into adm from public.profiles where id=p_user_id;
 b:=public.spend_fuse_credits(p_user_id,p_credits,debit);
 if b is null then return null; end if;
 update public.jobs set credits=p_credits,credit_debit_id=debit,meta=coalesce(meta,'{}'::jsonb)||jsonb_build_object('reserved',true,'charged',not coalesce(adm,false)) where request_id=p_request_id;
 return b;
end; $function$;

CREATE OR REPLACE FUNCTION public.higgsfield_fail_job(p_request_id text, p_message text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare j public.jobs%rowtype;
begin
 select * into j from public.jobs where request_id=p_request_id for update;
 if not found or (p_request_id not like 'hf:%' and p_request_id not like 'scene-pilot:%') or coalesce(j.meta->>'provider','') not in ('higgsfield','wavespeed-magi-scene-pilot') then raise exception 'Job not found'; end if;
 if j.status='failed' then return true; end if;
 if j.status<>'processing' then return false; end if;
 if coalesce((j.meta->>'charged')::boolean,false) and j.credits>0 then
  if j.credit_debit_id is null then perform public.add_credits(j.user_id,j.credits,'refund');
  else perform public.refund_fuse_credits(j.user_id,j.credit_debit_id,j.credits,'job:'||p_request_id); end if;
 end if;
 update public.jobs set status='failed',error_message=left(p_message,500),meta=coalesce(meta,'{}'::jsonb)||'{"refunded":true}'::jsonb where request_id=p_request_id;
 return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.client_agent_start(p_user uuid, p_key uuid, p_profile jsonb, p_market text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare j public.client_agent_jobs; bal integer; debit uuid:=gen_random_uuid(); admin_user boolean;
begin
  select coalesce(is_admin,false) into admin_user from public.profiles where id=p_user for update;
  if not found then raise exception 'Account not found'; end if;
  select credits into bal from public.fuse_credit_balances where id=p_user;
  select * into j from public.client_agent_jobs where user_id=p_user and request_key=p_key;
  if found then return jsonb_build_object('job',to_jsonb(j),'credits',bal,'reused',true); end if;
  select * into j from public.client_agent_jobs where user_id=p_user and status not in ('completed','failed') limit 1;
  if found then return jsonb_build_object('job',to_jsonb(j),'credits',bal,'reused',true); end if;
  if coalesce(bal,0)<18 then raise exception 'You need 18 credits to research up to three prospects.'; end if;
  if (select count(*) from public.client_agent_jobs where user_id=p_user and created_at>now()-interval '1 hour')>=6 then raise exception 'Please allow your current research to settle before starting more searches.'; end if;
  if admin_user then
    debit:=null;
    update public.profiles set credits=credits-18 where id=p_user returning credits into bal;
  else
    bal:=public.spend_fuse_credits(p_user,18,debit);
  end if;
  if bal is null then raise exception 'You need 18 credits to research up to three prospects.'; end if;
  insert into public.client_agent_jobs(user_id,request_key,profile_snapshot,market,credits_charged,credit_debit_id) values(p_user,p_key,p_profile,p_market,18,debit) returning * into j;
  insert into public.credit_ledger(user_id,amount,balance_after,reason) values(p_user,-18,bal,'client_agent_research:'||j.id::text);
  return jsonb_build_object('job',to_jsonb(j),'credits',bal,'reused',false);
end $function$;

CREATE OR REPLACE FUNCTION public.client_agent_finish(p_id uuid, p_lease uuid, p_rows jsonb, p_error text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare j public.client_agent_jobs; n integer; refund integer; bal integer;
begin
  select * into j from public.client_agent_jobs where id=p_id for update;
  if not found then raise exception 'Research not found'; end if;
  if j.status in ('completed','failed') then return jsonb_build_object('already_finished',true); end if;
  if j.lease_token is distinct from p_lease then raise exception 'Research lease expired'; end if;
  n=least(3,jsonb_array_length(p_rows));
  if n>0 then
    insert into public.client_prospects(user_id,brand_name,niche,location,website,contact_name,email,whatsapp,instagram,founder_name,founder_title,founder_linkedin,current_activity,current_activity_url,visible_problem,service,offer_price,offer_currency,source,source_links,qualification_json,pitch_email,pitch_instagram,pitch_linkedin,portfolio_url,research_date,opportunity_score,status)
    select j.user_id,r.brand_name,r.niche,r.location,r.website,r.contact_name,r.email,r.whatsapp,r.instagram,r.founder_name,r.founder_title,r.founder_linkedin,r.current_activity,r.current_activity_url,r.visible_problem,r.service,r.offer_price,r.offer_currency,'Fuse Client Agent v2',r.source_links,r.qualification_json,r.pitch_email,r.pitch_instagram,r.pitch_linkedin,r.portfolio_url,now(),r.opportunity_score,'new'
    from jsonb_to_recordset(p_rows) as r(brand_name text,niche text,location text,website text,contact_name text,email text,whatsapp text,instagram text,founder_name text,founder_title text,founder_linkedin text,current_activity text,current_activity_url text,visible_problem text,service text,offer_price numeric,offer_currency text,source_links jsonb,qualification_json jsonb,pitch_email text,pitch_instagram text,pitch_linkedin text,portfolio_url text,opportunity_score integer) limit 3;
  end if;
  refund=greatest(0,j.credits_charged-(n*6));
  if refund>0 then
    if j.credit_debit_id is null then
      update public.profiles set credits=credits+refund where id=j.user_id;
    else
      refund:=public.refund_fuse_credits(j.user_id,j.credit_debit_id,refund,'client-agent:'||j.id::text);
    end if;
    select credits into bal from public.fuse_credit_balances where id=j.user_id;
    insert into public.credit_ledger(user_id,amount,balance_after,reason) values(j.user_id,refund,bal,'client_agent_research_refund:'||j.id::text);
  end if;
  update public.client_agent_jobs set status=case when p_error is null then 'completed' else 'failed' end,
    result_count=n,credits_refunded=refund,completed_at=now(),updated_at=now(),lease_until=null,lease_token=null,
    message=case when p_error is not null then p_error when n=3 then 'Three researched prospects are ready.' else n::text||' prospects met the evidence standard.'||case when refund>0 then ' Unused credits were returned.' else '' end end,
    last_error=p_error where id=p_id;
  return jsonb_build_object('count',n,'refund',refund);
end $function$;
