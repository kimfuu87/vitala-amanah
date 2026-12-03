begin;

insert into auth.users(id,email,email_confirmed_at)
select md5('founding-test-'||n)::uuid,'founding-test-'||n||'@example.test',
       case when n=23 then null else now() end
from generate_series(1,25) n;
update public.profiles set onboarding_complete=true where id in
  (select md5('founding-test-'||n)::uuid from generate_series(1,25) n);

-- An existing Family trial is preserved and consumes no Pro place.
insert into public.launch_offer_claims(owner_id,offer_code,ends_at)
  values(md5('founding-test-22')::uuid,'FOUNDING20_3MONTH_FAMILY',now()+interval '2 months');
update public.profiles set plan='family' where id=md5('founding-test-22')::uuid;
update public.profiles set plan='pro' where id=md5('founding-test-24')::uuid;

set local role anon;
do $$
begin
  if public.founding_pro_availability() <> '{"capacity":20,"remaining":20}'::jsonb then
    raise exception 'Anonymous visitors should see availability only';
  end if;
end;
$$;
reset role;

set local role authenticated;
do $$
declare
  result jsonb;
  n integer;
  denied boolean;
begin
  perform set_config('request.jwt.claim.sub',md5('founding-test-22')::uuid::text,true);
  result:=public.claim_founding_pro_trial();
  if result->'claim'->>'plan'<>'family' or (result->>'remaining')::integer<>20 then
    raise exception 'Existing Family grant must be preserved';
  end if;
  for n in 23..24 loop
    perform set_config('request.jwt.claim.sub',md5('founding-test-'||n)::uuid::text,true);
    denied:=false;
    begin
      perform public.claim_founding_pro_trial();
    exception when raise_exception then denied:=true;
    end;
    if not denied then raise exception 'Unverified and already-paid accounts are ineligible'; end if;
  end loop;

  perform set_config('request.jwt.claim.sub',md5('founding-test-1')::uuid::text,true);
  result:=public.claim_founding_pro_trial();
  if result->'claim'->>'plan'<>'pro' or (result->'claim'->>'ends_at')::timestamptz<>now()+interval '6 months'
    or (result->>'remaining')::integer<>19 then
    raise exception 'Trial must grant six months and consume one place: %',result;
  end if;
  if public.claim_founding_pro_trial()<>result then
    raise exception 'Retrying the claim must return the same entitlement';
  end if;

  for n in 2..20 loop
    perform set_config('request.jwt.claim.sub',md5('founding-test-'||n)::uuid::text,true);
    perform public.claim_founding_pro_trial();
  end loop;
  perform set_config('request.jwt.claim.sub',md5('founding-test-21')::uuid::text,true);
  denied:=false;
  begin
    perform public.claim_founding_pro_trial();
  exception when raise_exception then denied:=true;
  end;
  if not denied then raise exception 'The 21st account must not receive Pro'; end if;
end;
$$;

reset role;
delete from auth.users where id=md5('founding-test-20')::uuid;
update public.launch_offer_claims set ends_at=now()-interval '1 minute'
  where owner_id in (md5('founding-test-1')::uuid,md5('founding-test-2')::uuid);
insert into public.subscriptions(id,owner_id,stripe_customer_id,status,plan,billing_cycle,current_period_end)
values('sub_founding_upgrade',md5('founding-test-2')::uuid,'cus_founding_upgrade','active','family','annual',now()+interval '1 year');

set local role service_role;
select public.process_founding_trial_expiry();
reset role;
do $$
begin
  if (select plan from public.profiles where id=md5('founding-test-1')::uuid)<>'free' then
    raise exception 'An expired trial must return to Free';
  end if;
  if (select plan from public.profiles where id=md5('founding-test-2')::uuid)<>'family' then
    raise exception 'A paid upgrade must be preserved after trial expiry';
  end if;
  if (select count(*) from public.payment_records where owner_id in
    (select md5('founding-test-'||n)::uuid from generate_series(1,25) n))<>0 then
    raise exception 'Free trials must not record a payment';
  end if;
  if (continuity.founding_pro_availability()->>'remaining')::integer<>0 then
    raise exception 'Expiry and deletion must not reopen used places';
  end if;
end;
$$;

rollback;
