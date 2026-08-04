create or replace function public.restore_underlying_entitlement(target_user_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare underlying record;
begin
  select plan,billing_cycle,current_period_end into underlying from public.subscriptions
  where owner_id=target_user_id and status in ('active','trialing')
  order by case when status='active' then 0 else 1 end,current_period_end desc nulls last limit 1;
  if underlying.plan is not null then
    update public.profiles set plan=underlying.plan,billing_cycle=underlying.billing_cycle,
      renewal_date=underlying.current_period_end::date,grace_period_ends_at=null,updated_at=now() where id=target_user_id;
  else
    update public.profiles set plan='free',renewal_date=null,grace_period_ends_at=null,updated_at=now() where id=target_user_id;
  end if;
end $$;
revoke all on function public.restore_underlying_entitlement(uuid) from public;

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
  perform public.restore_underlying_entitlement(target_user_id);
  insert into public.admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status,details)
  values(auth.uid(),'revoke_package','user',target_user_id::text,previous_plan,(select plan from public.profiles where id=target_user_id),jsonb_build_object('grant_id',grant_id,'reason',trim(revoke_reason)));
end $$;

create or replace function public.process_admin_grant_expiry()
returns jsonb language plpgsql security definer set search_path=public as $$
declare grant_row record; expired_count integer:=0;
begin
  for grant_row in select * from public.admin_package_grants where status='active' and ends_at<=now() for update loop
    update public.admin_package_grants set status='expired' where id=grant_row.id;
    update public.subscriptions set status='expired',updated_at=now() where id='admin-grant-'||grant_row.id;
    perform public.restore_underlying_entitlement(grant_row.owner_id);
    insert into public.notifications(owner_id,category,title,message,action_url,dedupe_key)
    values(grant_row.owner_id,'billing','Complimentary access ended','Your complimentary access has ended. Any underlying subscription has been restored; your records remain preserved.','/app','admin-grant-expired-'||grant_row.id) on conflict do nothing;
    expired_count:=expired_count+1;
  end loop;
  return jsonb_build_object('expired',expired_count,'processed_at',now());
end $$;
