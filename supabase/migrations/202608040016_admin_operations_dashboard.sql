alter table public.profiles add column if not exists is_demo boolean not null default false;
update public.profiles set is_demo=true where id='432015d7-7053-4c98-88ff-c0d80faa08bf';

create table if not exists public.admin_action_events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id text not null,
  previous_status text,
  new_status text,
  created_at timestamptz not null default now()
);
alter table public.admin_action_events enable row level security;

insert into public.admin_roles(user_id,role)
select id,'owner' from auth.users where lower(email) in (
  lower('kimfuu87@hotmail.com'),
  lower('257437484+kimfuu87@users.noreply.github.com')
) on conflict(user_id) do update set role='owner';

create or replace function public.is_vitala_admin()
returns boolean language sql security definer stable set search_path=public as $$
  select exists(select 1 from public.admin_roles where user_id=auth.uid() and role in ('owner','admin'));
$$;
revoke all on function public.is_vitala_admin() from public;
grant execute on function public.is_vitala_admin() to authenticated;

create or replace function public.admin_operations_dashboard(search_text text default '')
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare q text := '%'||lower(trim(coalesce(search_text,'')))||'%';
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  return jsonb_build_object(
    'generated_at',now(),
    'metrics',jsonb_build_object(
      'users',(select count(*) from public.profiles p where not coalesce(p.is_demo,false)),
      'new_users_30d',(select count(*) from public.profiles p where not coalesce(p.is_demo,false) and p.created_at>=now()-interval '30 days'),
      'free_users',(select count(*) from public.profiles p where not coalesce(p.is_demo,false) and p.plan='free'),
      'pro_users',(select count(*) from public.profiles p where not coalesce(p.is_demo,false) and p.plan='pro'),
      'family_users',(select count(*) from public.profiles p where not coalesce(p.is_demo,false) and p.plan='family'),
      'active_subscriptions',(select count(*) from public.subscriptions s where s.status in ('active','trialing')),
      'mrr_sen',(select coalesce(sum(case when s.billing_cycle='annual' then case s.plan when 'family' then 39900/12 when 'pro' then 19900/12 else 0 end else case s.plan when 'family' then 3990 when 'pro' then 1990 else 0 end end),0) from public.subscriptions s where s.status='active'),
      'collected_sen',(select coalesce(sum(pr.amount_sen),0) from public.payment_records pr where pr.status='paid'),
      'failed_payments',(select count(*) from public.payment_records pr where pr.status='failed'),
      'failed_amount_sen',(select coalesce(sum(pr.amount_sen),0) from public.payment_records pr where pr.status='failed'),
      'active_trials',(select count(*) from public.launch_offer_claims c where c.status='active' and c.ends_at>now()),
      'trials_expiring_14d',(select count(*) from public.launch_offer_claims c where c.status='active' and c.ends_at between now() and now()+interval '14 days'),
      'storage_bytes',(select coalesce(sum(p.storage_used_bytes),0) from public.profiles p where not coalesce(p.is_demo,false)),
      'records',(select coalesce(sum(p.record_count),0) from public.profiles p where not coalesce(p.is_demo,false)),
      'reports_generated',(select count(*) from public.report_events),
      'feedback_received',(select count(*) from public.feedback_submissions),
      'open_requests',(select count(*) from public.account_requests r where r.status='requested'),
      'professional_applications',(select count(*) from public.professionals p where not p.is_directory_demo and p.application_status not in ('Private','Published','Rejected'))
    ),
    'users',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'email',u.email,'full_name',p.full_name,'plan',p.plan,'billing_cycle',p.billing_cycle,
      'account_type',p.account_type,'created_at',p.created_at,'last_sign_in_at',u.last_sign_in_at,
      'email_verified',u.email_confirmed_at is not null,'renewal_date',p.renewal_date,
      'grace_period_ends_at',p.grace_period_ends_at,'storage_used_bytes',p.storage_used_bytes,
      'record_count',p.record_count,'household_members',(select count(*) from public.household_members hm where hm.managed_by=p.id and hm.role<>'owner' and hm.deleted_at is null),
      'payments',(select count(*) from public.payment_records pr where pr.owner_id=p.id),
      'paid_sen',(select coalesce(sum(pr.amount_sen),0) from public.payment_records pr where pr.owner_id=p.id and pr.status='paid'),
      'subscription_status',(select s.status from public.subscriptions s where s.owner_id=p.id order by s.updated_at desc limit 1)
    ) order by p.created_at desc) from public.profiles p join auth.users u on u.id=p.id
      where not coalesce(p.is_demo,false) and (trim(coalesce(search_text,''))='' or lower(coalesce(u.email,'')||' '||coalesce(p.full_name,'')) like q)),'[]'::jsonb),
    'payments',coalesce((select jsonb_agg(jsonb_build_object(
      'id',pr.id,'email',u.email,'provider',pr.provider,'amount_sen',pr.amount_sen,'currency',pr.currency,
      'status',pr.status,'external_reference',pr.external_reference,'receipt_url',pr.receipt_url,
      'paid_at',pr.paid_at,'created_at',pr.created_at
    ) order by pr.created_at desc) from public.payment_records pr join auth.users u on u.id=pr.owner_id),'[]'::jsonb),
    'subscriptions',coalesce((select jsonb_agg(jsonb_build_object(
      'id',s.id,'email',u.email,'plan',s.plan,'billing_cycle',s.billing_cycle,'status',s.status,
      'current_period_end',s.current_period_end,'cancel_at_period_end',s.cancel_at_period_end,
      'grace_period_ends_at',s.grace_period_ends_at,'created_at',s.created_at,'updated_at',s.updated_at
    ) order by s.updated_at desc) from public.subscriptions s join auth.users u on u.id=s.owner_id),'[]'::jsonb),
    'feedback',coalesce((select jsonb_agg(jsonb_build_object(
      'id',f.id,'email',u.email,'rating',f.rating,'feedback',f.feedback,
      'contact_permission',f.contact_permission,'created_at',f.created_at
    ) order by f.created_at desc) from public.feedback_submissions f join auth.users u on u.id=f.owner_id),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object(
      'id',r.id,'email',u.email,'request_type',r.request_type,'status',r.status,
      'recovery_until',r.recovery_until,'created_at',r.created_at,'completed_at',r.completed_at
    ) order by r.created_at desc) from public.account_requests r join auth.users u on u.id=r.owner_id),'[]'::jsonb),
    'professionals',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'name',p.name,'organisation',p.organisation,'category',p.category,
      'registration_details',p.registration_details,'licence_expiry',p.licence_expiry,
      'application_status',p.application_status,'created_at',p.created_at
    ) order by p.created_at desc) from public.professionals p where not p.is_directory_demo),'[]'::jsonb),
    'actions',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'admin_email',u.email,'action',a.action,'target_type',a.target_type,
      'target_id',a.target_id,'previous_status',a.previous_status,'new_status',a.new_status,'created_at',a.created_at
    ) order by a.created_at desc) from (select * from public.admin_action_events order by created_at desc limit 50) a join auth.users u on u.id=a.admin_id),'[]'::jsonb)
  );
end $$;
revoke all on function public.admin_operations_dashboard(text) from public;
grant execute on function public.admin_operations_dashboard(text) to authenticated;

create or replace function public.admin_update_request(request_id uuid,new_status text)
returns void language plpgsql security definer set search_path=public as $$
declare old_status text;
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  if new_status not in ('requested','in_progress','completed','rejected') then raise exception 'Invalid status'; end if;
  select status into old_status from public.account_requests where id=request_id for update;
  if old_status is null then raise exception 'Request not found'; end if;
  update public.account_requests set status=new_status,completed_at=case when new_status='completed' then now() else null end where id=request_id;
  insert into public.admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status)
  values(auth.uid(),'update_status','account_request',request_id::text,old_status,new_status);
end $$;
revoke all on function public.admin_update_request(uuid,text) from public;
grant execute on function public.admin_update_request(uuid,text) to authenticated;

create or replace function public.admin_update_professional(professional_id uuid,new_status text)
returns void language plpgsql security definer set search_path=public as $$
declare old_status text;
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  if new_status not in ('Draft','Submitted','Preliminary Check','Admin Review','Verified','Published','Rejected','Suspended') then raise exception 'Invalid status'; end if;
  select application_status into old_status from public.professionals where id=professional_id and not is_directory_demo for update;
  if old_status is null then raise exception 'Professional application not found'; end if;
  update public.professionals set application_status=new_status,updated_at=now() where id=professional_id;
  insert into public.admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status)
  values(auth.uid(),'update_status','professional',professional_id::text,old_status,new_status);
end $$;
revoke all on function public.admin_update_professional(uuid,text) from public;
grant execute on function public.admin_update_professional(uuid,text) to authenticated;

comment on function public.admin_operations_dashboard(text) is 'Returns operational metadata only; never asset contents, family records, medical data, documents, or vault secrets.';
