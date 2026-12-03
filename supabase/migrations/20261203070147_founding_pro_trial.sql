-- Keep previous Family grants and use the same subscription ledger for the new Pro offer.
alter table public.launch_offer_claims alter column feedback_id drop not null;
revoke execute on function public.claim_founding_feedback_trial(text,integer,boolean) from public, anon, authenticated;

-- This ledger keeps the cap fixed even after a claimant deletes their account.
-- The ledger contains only opaque claim IDs, with no account identifiers or foreign keys.
create table continuity.founding_pro_placements (
  claim_id uuid primary key
);
alter table continuity.founding_pro_placements enable row level security;

create function continuity.founding_pro_availability()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('capacity',20,'remaining',greatest(0,20-count(*)))
  from continuity.founding_pro_placements;
$$;

create function continuity.founding_pro_eligible(owner uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=owner and p.plan='free' and p.onboarding_complete and not p.is_demo
      and u.email_confirmed_at is not null and u.is_anonymous is not true
      and lower(coalesce(u.email,'')) not in ('','demo@vitala-amanah.app')
      and not exists (select 1 from public.subscriptions s where s.owner_id=owner
        and ((s.stripe_customer_id is not null and s.status in ('active','trialing','past_due','incomplete','unpaid','paused'))
          or (s.status in ('active','trialing') and s.current_period_end>now())
          or s.grace_period_ends_at>now()))
  );
$$;

create function continuity.founding_pro_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select continuity.founding_pro_availability() || jsonb_build_object(
    'eligible',continuity.founding_pro_eligible(auth.uid()),
    'claim',(
      select jsonb_build_object(
        'ends_at',c.ends_at,
        'ends_on',(c.ends_at at time zone 'Asia/Kuala_Lumpur')::date,
        'status',case when c.status='active' and c.ends_at<=now() then 'expired' else c.status end,
        'plan',case when c.offer_code='FOUNDING20_6MONTH_PRO' then 'pro' else 'family' end
      ) from public.launch_offer_claims c where c.owner_id=auth.uid()
    )
  );
$$;

create function continuity.claim_founding_pro_trial()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner uuid:=auth.uid();
  placement uuid;
  ending timestamptz:=now()+interval '6 months';
begin
  if owner is null then raise exception 'Sign in to claim this offer.'; end if;
  perform pg_advisory_xact_lock(202607160013);
  perform pg_advisory_xact_lock(hashtextextended(owner::text,1));
  perform 1 from public.profiles p where p.id=owner for update;

  if exists(select 1 from public.launch_offer_claims c where c.owner_id=owner) then
    return continuity.founding_pro_status();
  end if;
  if not continuity.founding_pro_eligible(owner) then
    raise exception 'The offer is for verified Free accounts that have finished setup.';
  end if;
  if (continuity.founding_pro_availability()->>'remaining')::integer=0 then
    raise exception 'All 20 Pro trial places have been claimed.';
  end if;

  insert into public.launch_offer_claims(owner_id,offer_code,ends_at)
    values(owner,'FOUNDING20_6MONTH_PRO',ending) returning id into placement;
  insert into continuity.founding_pro_placements(claim_id) values(placement);
  insert into public.subscriptions(id,owner_id,status,plan,billing_cycle,current_period_end)
    values('founding-trial-'||owner,owner,'trialing','pro','monthly',ending);
  update public.profiles set plan='pro',billing_cycle='monthly',renewal_date=(ending at time zone 'Asia/Kuala_Lumpur')::date,
    grace_period_ends_at=null,updated_at=now() where id=owner;
  insert into public.audit_events(owner_id,action,entity_type,entity_id,details,is_demo)
    values(owner,'founding_trial_claimed','subscription',placement,jsonb_build_object('plan','pro','ends_at',ending),false);
  return continuity.founding_pro_status();
end;
$$;

-- Allow anonymous visitors to see totals. The claim and private status require sign-in.
grant usage on schema continuity to anon;
revoke all on function continuity.founding_pro_availability(), continuity.founding_pro_eligible(uuid),
  continuity.founding_pro_status(), continuity.claim_founding_pro_trial() from public, anon, authenticated;
grant execute on function continuity.founding_pro_availability() to anon, authenticated;
grant execute on function continuity.founding_pro_status(), continuity.claim_founding_pro_trial() to authenticated;

create function public.founding_pro_availability()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select continuity.founding_pro_availability();
$$;
create or replace function public.founding_trial_status()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select continuity.founding_pro_status();
$$;
create function public.claim_founding_pro_trial()
returns jsonb language sql security invoker set search_path = '' as $$
  select continuity.claim_founding_pro_trial();
$$;
revoke all on function public.founding_pro_availability(), public.founding_trial_status(),
  public.claim_founding_pro_trial() from public, anon, authenticated;
grant execute on function public.founding_pro_availability() to anon, authenticated;
grant execute on function public.founding_trial_status(), public.claim_founding_pro_trial() to authenticated;

create or replace function public.process_founding_trial_expiry()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  claim public.launch_offer_claims%rowtype;
  payment public.subscriptions%rowtype;
  days_left integer;
  package_name text;
  reminded integer:=0;
  expired integer:=0;
begin
  for claim in select * from public.launch_offer_claims where status='active' for update skip locked loop
    package_name:=case when claim.offer_code='FOUNDING20_6MONTH_PRO' then 'Pro' else 'Family' end;
    days_left:=ceil(extract(epoch from (claim.ends_at-now()))/86400);
    if claim.ends_at<=now() then
      perform pg_advisory_xact_lock(hashtextextended(claim.owner_id::text,1));
      update public.launch_offer_claims set status='expired' where id=claim.id;
      update public.subscriptions set status='expired',updated_at=now() where id='founding-trial-'||claim.owner_id;
      if not exists(select 1 from public.admin_package_grants g where g.owner_id=claim.owner_id and g.status='active' and g.ends_at>now()) then
        select * into payment from public.subscriptions s where s.owner_id=claim.owner_id and s.stripe_customer_id is not null
          and ((s.status in ('active','trialing') and s.current_period_end>now()) or s.grace_period_ends_at>now())
          order by (s.status in ('active','trialing')) desc,s.current_period_end desc nulls last limit 1;
        if payment.id is null then
          update public.profiles set plan='free',renewal_date=null,grace_period_ends_at=null,updated_at=now() where id=claim.owner_id;
        else
          update public.profiles set plan=payment.plan,billing_cycle=payment.billing_cycle,renewal_date=payment.current_period_end::date,
            grace_period_ends_at=payment.grace_period_ends_at,updated_at=now() where id=claim.owner_id;
        end if;
      end if;
      insert into public.notifications(owner_id,category,title,message,action_url,dedupe_key)
      values(claim.owner_id,'billing','Your complimentary '||package_name||' access has ended',
        'Your saved records are still available. Visit Billing to check your current plan.',
        '/app?view=billing','founding-expired-'||claim.id) on conflict do nothing;
      insert into public.audit_events(owner_id,action,entity_type,entity_id,details,is_demo)
      values(claim.owner_id,'founding_trial_expired','subscription',claim.id,jsonb_build_object('ended_at',claim.ends_at),false);
      expired:=expired+1;
    elsif days_left in (14,3,1) then
      insert into public.notifications(owner_id,category,title,message,action_url,dedupe_key)
      values(claim.owner_id,'billing','Your complimentary access ends soon',
        'Your trial of '||package_name||' ends in '||days_left||case when days_left=1 then ' day.' else ' days.' end,
        '/app?view=billing','founding-reminder-'||claim.id||'-'||days_left) on conflict do nothing;
      if found then reminded:=reminded+1; end if;
    end if;
  end loop;
  return jsonb_build_object('expired',expired,'reminders_created',reminded,'processed_at',now());
end;
$$;
revoke all on function public.process_founding_trial_expiry() from public, anon, authenticated;
grant execute on function public.process_founding_trial_expiry() to service_role;
