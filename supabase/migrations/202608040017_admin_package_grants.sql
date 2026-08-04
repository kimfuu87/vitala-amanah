alter table public.admin_action_events add column if not exists details jsonb not null default '{}'::jsonb;

create table if not exists public.admin_package_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id) on delete restrict,
  plan text not null check(plan in ('pro','family')),
  reason text not null check(char_length(trim(reason)) between 10 and 500),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active' check(status in ('active','expired','revoked')),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check(ends_at>starts_at)
);
create unique index if not exists one_active_admin_grant_per_user on public.admin_package_grants(owner_id) where status='active';
alter table public.admin_package_grants enable row level security;
create policy "grant owner read" on public.admin_package_grants for select to authenticated using(owner_id=auth.uid());

create or replace function public.admin_grant_package(target_user_id uuid,package text,access_ends_at timestamptz,grant_reason text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare previous_plan text; grant_id uuid;
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  if package not in ('pro','family') then raise exception 'Choose Pro or Family'; end if;
  if access_ends_at<=now() or access_ends_at>now()+interval '1 year' then raise exception 'Expiry must be within the next 12 months'; end if;
  if char_length(trim(coalesce(grant_reason,'')))<10 then raise exception 'Enter a clear reason of at least 10 characters'; end if;
  if not exists(select 1 from public.profiles where id=target_user_id) then raise exception 'User not found'; end if;
  if exists(select 1 from public.subscriptions where owner_id=target_user_id and status in ('active','trialing') and id not like 'founding-trial-%' and id not like 'admin-grant-%') then
    raise exception 'This user has a provider-managed subscription. Manage it through the billing provider.';
  end if;
  select plan into previous_plan from public.profiles where id=target_user_id for update;
  update public.admin_package_grants set status='revoked',revoked_at=now() where owner_id=target_user_id and status='active';
  insert into public.admin_package_grants(owner_id,granted_by,plan,reason,ends_at)
  values(target_user_id,auth.uid(),package,trim(grant_reason),access_ends_at) returning id into grant_id;
  insert into public.subscriptions(id,owner_id,status,plan,billing_cycle,current_period_end,updated_at)
  values('admin-grant-'||grant_id,target_user_id,'complimentary',package,'monthly',access_ends_at,now());
  update public.profiles set plan=package,billing_cycle='monthly',renewal_date=access_ends_at::date,grace_period_ends_at=null,updated_at=now() where id=target_user_id;
  insert into public.notifications(owner_id,category,title,message,action_url,dedupe_key)
  values(target_user_id,'billing','Complimentary access granted','An administrator granted complimentary '||initcap(package)||' access until '||access_ends_at::date||'. No payment was recorded.','/app','admin-grant-'||grant_id);
  insert into public.admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status,details)
  values(auth.uid(),'grant_package','user',target_user_id::text,previous_plan,package,jsonb_build_object('grant_id',grant_id,'ends_at',access_ends_at,'reason',trim(grant_reason)));
  return jsonb_build_object('id',grant_id,'plan',package,'ends_at',access_ends_at,'status','active');
end $$;
revoke all on function public.admin_grant_package(uuid,text,timestamptz,text) from public;
grant execute on function public.admin_grant_package(uuid,text,timestamptz,text) to authenticated;

create or replace function public.admin_revoke_package(target_user_id uuid,revoke_reason text)
returns void language plpgsql security definer set search_path=public as $$
declare previous_plan text; grant_id uuid;
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  if char_length(trim(coalesce(revoke_reason,'')))<10 then raise exception 'Enter a clear reason of at least 10 characters'; end if;
  select id,plan into grant_id,previous_plan from public.admin_package_grants where owner_id=target_user_id and status='active' for update;
  if grant_id is null then raise exception 'No active administrator grant found'; end if;
  update public.admin_package_grants set status='revoked',revoked_at=now() where id=grant_id;
  update public.subscriptions set status='revoked',updated_at=now() where id='admin-grant-'||grant_id;
  update public.profiles set plan='free',renewal_date=null,grace_period_ends_at=null,updated_at=now() where id=target_user_id;
  insert into public.admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status,details)
  values(auth.uid(),'revoke_package','user',target_user_id::text,previous_plan,'free',jsonb_build_object('grant_id',grant_id,'reason',trim(revoke_reason)));
end $$;
revoke all on function public.admin_revoke_package(uuid,text) from public;
grant execute on function public.admin_revoke_package(uuid,text) to authenticated;

create or replace function public.admin_package_grants_data()
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.is_vitala_admin() then raise exception 'Owner access required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id',g.id,'owner_id',g.owner_id,'email',u.email,'plan',g.plan,'reason',g.reason,
    'starts_at',g.starts_at,'ends_at',g.ends_at,'status',g.status,'revoked_at',g.revoked_at,
    'granted_by_email',administrator.email,'created_at',g.created_at
  ) order by g.created_at desc) from public.admin_package_grants g
  join auth.users u on u.id=g.owner_id join auth.users administrator on administrator.id=g.granted_by),'[]'::jsonb);
end $$;
revoke all on function public.admin_package_grants_data() from public;
grant execute on function public.admin_package_grants_data() to authenticated;

create or replace function public.process_admin_grant_expiry()
returns jsonb language plpgsql security definer set search_path=public as $$
declare grant_row record; expired_count integer:=0;
begin
  for grant_row in select * from public.admin_package_grants where status='active' and ends_at<=now() for update loop
    update public.admin_package_grants set status='expired' where id=grant_row.id;
    update public.subscriptions set status='expired',updated_at=now() where id='admin-grant-'||grant_row.id;
    if not exists(select 1 from public.subscriptions where owner_id=grant_row.owner_id and status in ('active','trialing')) then
      update public.profiles set plan='free',renewal_date=null,updated_at=now() where id=grant_row.owner_id;
    end if;
    insert into public.notifications(owner_id,category,title,message,action_url,dedupe_key)
    values(grant_row.owner_id,'billing','Complimentary access ended','Your complimentary access has ended. Your records are preserved under the Free plan.','/app','admin-grant-expired-'||grant_row.id) on conflict do nothing;
    expired_count:=expired_count+1;
  end loop;
  return jsonb_build_object('expired',expired_count,'processed_at',now());
end $$;
revoke all on function public.process_admin_grant_expiry() from public;
grant execute on function public.process_admin_grant_expiry() to service_role;

comment on table public.admin_package_grants is 'Audited complimentary entitlements. These are not payments and never create payment records.';
