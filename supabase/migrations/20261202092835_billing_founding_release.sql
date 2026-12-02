alter table public.account_requests drop constraint if exists account_requests_request_type_check;
alter table public.account_requests add constraint account_requests_request_type_check
  check (request_type in ('export','deletion','deletion_cancel','assisted_setup'));
create unique index assisted_setup_one_open on public.account_requests(owner_id)
  where request_type='assisted_setup' and status in ('requested','in_progress');

create or replace function public.protect_profile_entitlements()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated','anon') then return new; end if;
  if tg_op='INSERT' then
    if new.plan<>'free' or new.billing_cycle<>'monthly' or new.renewal_date is not null
      or new.grace_period_ends_at is not null or new.stripe_customer_id is not null
      or new.storage_used_bytes<>0 or new.record_count<>0 then
      raise exception 'Billing entitlements can only be granted by the server';
    end if;
  elsif new.plan is distinct from old.plan or new.billing_cycle is distinct from old.billing_cycle
    or new.renewal_date is distinct from old.renewal_date or new.grace_period_ends_at is distinct from old.grace_period_ends_at
    or new.stripe_customer_id is distinct from old.stripe_customer_id
    or new.storage_used_bytes is distinct from old.storage_used_bytes or new.record_count is distinct from old.record_count then
      raise exception 'Billing entitlements can only be changed by the server';
  end if;
  return new;
end;
$$;
drop trigger protect_profile_entitlements on public.profiles;
create trigger protect_profile_entitlements before insert or update on public.profiles
  for each row execute function public.protect_profile_entitlements();

alter table public.subscriptions add column stripe_event_at timestamptz;
alter table public.payment_records add column stripe_event_at timestamptz;

-- Record the verified payment and entitlement together. An error rolls back the provider event ID as well.
create function public.apply_vitala_stripe_event(event_id text, event_kind text, event_at timestamptz, info jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  subscriber uuid := (info->>'userId')::uuid;
  customer text := info->>'customer';
  saved public.subscriptions%rowtype;
  state text := info->>'status';
  grace timestamptz;
begin
  insert into public.payment_webhook_events(id,provider,event_type)
    values(event_id,'stripe',event_kind) on conflict (id) do nothing;
  if not found then return false; end if;
  if subscriber is null then
    select p.id into subscriber from public.profiles p where p.stripe_customer_id=customer;
  end if;
  if subscriber is null then raise exception 'Unknown billing owner'; end if;
  perform pg_advisory_xact_lock(hashtextextended(subscriber::text,1));
  if customer is not null then
    update public.profiles set stripe_customer_id=customer where id=subscriber;
  end if;

  if event_kind in ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted') then
    if state in ('past_due','unpaid','canceled','paused') then
      select s.grace_period_ends_at into grace from public.subscriptions s where s.id=info->>'id';
      grace := coalesce(grace,event_at+interval '30 days');
    end if;
    insert into public.subscriptions as s(id,owner_id,stripe_customer_id,status,plan,billing_cycle,price_id,current_period_end,
      cancel_at_period_end,grace_period_ends_at,stripe_event_at)
    values(info->>'id',subscriber,customer,state,info->>'plan',info->>'cycle',info->>'priceId',
      (info->>'periodEnd')::timestamptz,coalesce((info->>'cancelAtEnd')::boolean,false),grace,event_at)
    on conflict (id) do update set status=excluded.status,plan=excluded.plan,billing_cycle=excluded.billing_cycle,
      price_id=excluded.price_id,current_period_end=excluded.current_period_end,
      cancel_at_period_end=excluded.cancel_at_period_end,grace_period_ends_at=excluded.grace_period_ends_at,
      stripe_event_at=excluded.stripe_event_at,updated_at=now()
    where s.owner_id=subscriber and (s.stripe_event_at is null or s.stripe_event_at<=event_at);

    if not exists(select 1 from public.admin_package_grants g where g.owner_id=subscriber and g.status='active' and g.ends_at>now()) then
      select * into saved from public.subscriptions s where s.owner_id=subscriber and s.stripe_customer_id is not null
        and ((s.status in ('active','trialing') and s.current_period_end>now()) or s.grace_period_ends_at>now())
      order by (s.status in ('active','trialing')) desc, s.current_period_end desc nulls last limit 1;
      if saved.id is not null then
        update public.profiles set plan=saved.plan,billing_cycle=saved.billing_cycle,
          renewal_date=saved.current_period_end::date,grace_period_ends_at=saved.grace_period_ends_at,updated_at=now() where id=subscriber;
      elsif not exists(select 1 from public.launch_offer_claims l where l.owner_id=subscriber and l.status='active' and l.ends_at>now()) then
        update public.profiles set plan='free',renewal_date=null,grace_period_ends_at=null,updated_at=now() where id=subscriber;
      end if;
    end if;
  elsif event_kind in ('invoice.payment_failed','invoice.payment_succeeded') then
    insert into public.payment_records as p(owner_id,provider,external_reference,amount_sen,currency,status,receipt_url,paid_at,stripe_event_at)
      values(subscriber,'stripe',info->>'id',(info->>'amount')::bigint,info->>'currency',
        case when event_kind='invoice.payment_succeeded' then 'paid' else 'failed' end,info->>'receipt',
        case when event_kind='invoice.payment_succeeded' then event_at end,event_at)
      on conflict (provider,external_reference) do update set amount_sen=excluded.amount_sen,
        status=excluded.status,receipt_url=excluded.receipt_url,paid_at=excluded.paid_at,stripe_event_at=excluded.stripe_event_at
      where p.owner_id=subscriber and (p.stripe_event_at is null or p.stripe_event_at<=event_at)
        and (p.status<>'paid' or excluded.status='paid');
  end if;
  return true;
end;
$$;
revoke all on function public.apply_vitala_stripe_event(text,text,timestamptz,jsonb) from public, anon, authenticated;
grant execute on function public.apply_vitala_stripe_event(text,text,timestamptz,jsonb) to service_role;
grant select, insert, update on public.payment_webhook_events, public.subscriptions, public.payment_records to service_role;
grant select, update on public.profiles to service_role;
grant select on public.admin_package_grants, public.launch_offer_claims to service_role;


-- Founding offers can expire after a trial user has already become a paying subscriber.
create or replace function public.process_founding_trial_expiry() returns jsonb
language plpgsql security definer set search_path=public as $$
declare claim record; days_left integer; reminded integer:=0; expired integer:=0;
begin
  for claim in select * from launch_offer_claims where status='active' for update skip locked loop
    days_left:=ceil(extract(epoch from (claim.ends_at-now()))/86400);
    if claim.ends_at<=now() then
      update launch_offer_claims set status='expired' where id=claim.id;
      update subscriptions set status='expired',updated_at=now() where id='founding-trial-'||claim.owner_id;
      if not exists(select 1 from admin_package_grants g where g.owner_id=claim.owner_id and g.status='active' and g.ends_at>now()) then
        perform public.restore_underlying_entitlement(claim.owner_id);
      end if;
      insert into notifications(owner_id,category,title,message,action_url,dedupe_key)
      values(claim.owner_id,'billing','Your complimentary Family access has ended','Your records are preserved. Features above Free limits are now read-only until you choose a plan.','/app','founding-expired-'||claim.id) on conflict do nothing;
      insert into audit_events(owner_id,action,entity_type,entity_id,details,is_demo)
      values(claim.owner_id,'founding_trial_expired','subscription',claim.id,jsonb_build_object('ended_at',claim.ends_at),false);
      expired:=expired+1;
    elsif days_left in (14,3,1) then
      insert into notifications(owner_id,category,title,message,action_url,dedupe_key)
      values(claim.owner_id,'billing','Your complimentary access ends soon','Your Family access ends in '||days_left||' day'||case when days_left=1 then '' else 's' end||'. Your records will remain available.','/app','founding-reminder-'||claim.id||'-'||days_left) on conflict do nothing;
      if found then reminded:=reminded+1; end if;
    end if;
  end loop;
  return jsonb_build_object('expired',expired,'reminders_created',reminded,'processed_at',now());
end; $$;
revoke all on function public.process_founding_trial_expiry() from public;
grant execute on function public.process_founding_trial_expiry() to service_role;

create or replace function public.admin_dashboard_summary() returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from admin_roles where user_id=auth.uid() and role in('owner','admin')) then raise exception 'Owner access required'; end if;
 return jsonb_build_object('users',(select count(*) from profiles),'family_accounts',(select count(*) from profiles where account_type='family'),
 'subscriptions',(select count(*) from subscriptions where status in('active','trialing')),'failed_payments',(select count(*) from payment_records where status='failed'),
 'professional_applications',(select count(*) from professionals where application_status not in('Private','Published')),'reports_generated',(select count(*) from report_events),
 'open_account_requests',(select count(*) from account_requests where status='requested'),'feedback_received',(select count(*) from feedback_submissions),
 'founding_places_remaining',greatest(0,20-(select count(*) from launch_offer_claims)));
end $$;
