begin;

insert into auth.users(id,email,email_confirmed_at)
values
  ('a0000000-0000-0000-0000-000000000001','continuity-owner@example.test',now()),
  ('a0000000-0000-0000-0000-000000000002','continuity-recipient@example.test',now()),
  ('a0000000-0000-0000-0000-000000000003','continuity-other@example.test',now());
update public.profiles set full_name='Continuity test owner',plan='family' where id='a0000000-0000-0000-0000-000000000001';
insert into public.family_packs(owner_id,sections)
values('a0000000-0000-0000-0000-000000000001',
  '{"emergency":"Call the family contact","documents":"Location for this owner only","immediate_action_checklist":"Arrange transport"}');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000001',true);
do $$
declare
  invite jsonb;
  task_id uuid;
  open_pack jsonb;
  owner_data jsonb;
  denied boolean;
begin
  invite := public.family_continuity('create',jsonb_build_object(
    'name','Recipient','email','CONTINUITY-RECIPIENT@example.test','expiry', now()+interval '30 days',
    'sections','["emergency","actions"]'::jsonb,'allowTasks',true
  ));
  if invite->>'token' is null then raise exception 'Invitation did not generate'; end if;
  perform public.family_continuity('seed_tasks','{"kind":"admission"}');
  perform public.family_continuity('seed_tasks','{"kind":"admission"}');
  owner_data := public.family_continuity('owner');
  if jsonb_array_length(owner_data->'tasks')<>4 then raise exception 'Repeated checklist seeding should not duplicate tasks'; end if;
  task_id := (owner_data->'tasks'->0->>'id')::uuid;
  perform public.family_continuity('update_task',jsonb_build_object('id',task_id,'assignee',invite->>'id'));

  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000003',true);
  denied := false;
  begin
    perform public.family_continuity('accept',jsonb_build_object('token',invite->>'token'));
  exception when sqlstate 'P0001' then denied := true;
  end;
  if not denied then raise exception 'A different recipient must not accept this invitation'; end if;

  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000002',true);
  perform public.family_continuity('accept',jsonb_build_object('token',invite->>'token'));
  if jsonb_array_length(public.family_continuity('inbox'))<>1 then raise exception 'Accepted invite missing from inbox'; end if;
  open_pack := public.family_continuity('open',jsonb_build_object('id',invite->>'id'));
  if open_pack->'sections' ? 'documents' or open_pack->'sections'->>'actions'<>'Arrange transport' then
    raise exception 'Only approved sections, including legacy actions, must appear';
  end if;
  perform public.family_continuity('update_task',jsonb_build_object('shareId',invite->>'id','id',task_id,'status','done'));
  perform public.family_continuity('test',jsonb_build_object('id',invite->>'id'));

  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000001',true);
  owner_data := public.family_continuity('owner');
  if owner_data->'invitations'->0->>'tested_at' is null or owner_data->'tasks'->0->>'status'<>'done' then
    raise exception 'The owner must see the recipient handover test and task update';
  end if;
  perform public.family_continuity('revoke',jsonb_build_object('id',invite->>'id'));
  perform set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000002',true);
  if jsonb_array_length(public.family_continuity('inbox'))<>0 then raise exception 'Revoked invite remains in inbox'; end if;
  denied := false;
  begin
    perform public.family_continuity('open',jsonb_build_object('id',invite->>'id'));
  exception when sqlstate 'P0001' then denied := true;
  end;
  if not denied then raise exception 'Revoked access must be denied'; end if;
end;
$$;

reset role;
set local role service_role;
do $$
declare
  owner uuid := 'a0000000-0000-0000-0000-000000000003';
  active jsonb := jsonb_build_object('id','sub_continuity_test','userId',owner,'customer','cus_continuity_test',
    'status','active','plan','family','cycle','annual','priceId','price_continuity_test','periodEnd',now()+interval '1 year');
  current_plan text;
begin
  if not public.apply_vitala_stripe_event('evt_continuity_1','customer.subscription.created',now(),active) then
    raise exception 'Subscription event should apply';
  end if;
  if public.apply_vitala_stripe_event('evt_continuity_1','customer.subscription.created',now(),active) then
    raise exception 'A retried event must not be processed twice';
  end if;
  perform public.apply_vitala_stripe_event('evt_continuity_2','customer.subscription.updated',now()-interval '1 day',
    active||'{"status":"incomplete"}');
  select plan into current_plan from public.profiles where id=owner;
  if current_plan<>'family' then raise exception 'An older subscription update must not replace a newer state'; end if;
  perform public.apply_vitala_stripe_event('evt_continuity_3','customer.subscription.deleted',now()+interval '1 second',
    active||'{"status":"canceled"}');
  if not exists(select 1 from public.profiles where id=owner and plan='family' and grace_period_ends_at>now()) then
    raise exception 'Cancellation should start a grace period';
  end if;
end;
$$;

rollback;
