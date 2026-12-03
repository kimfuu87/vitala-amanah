create schema if not exists continuity;
revoke all on schema continuity from public;
grant usage on schema continuity to authenticated;

create table continuity.invitations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_scope text not null,
  recipient_name text not null,
  recipient_email text not null,
  recipient_id uuid references auth.users(id) on delete set null,
  token_hash bytea unique,
  sections jsonb not null,
  allow_tasks boolean not null default false,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  last_accessed_at timestamptz,
  tested_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table continuity.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_scope text not null,
  kind text not null check (kind in ('admission', 'bereavement')),
  title text not null check (char_length(title) between 1 and 240),
  status text not null default 'open' check (status in ('open','in_progress','done')),
  assignee_id uuid references continuity.invitations(id) on delete set null,
  template_key integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id,profile_scope,kind,template_key)
);

create table continuity.events (
  id bigint generated always as identity primary key,
  invitation_id uuid not null references continuity.invitations(id) on delete cascade,
  kind text not null check (kind in ('created','link_refreshed','pack_updated','accepted','opened','tested','revoked')),
  created_at timestamptz not null default now()
);
create index on continuity.events (invitation_id, created_at desc);
create index on continuity.invitations (owner_id, profile_scope);
create index on continuity.invitations (recipient_id) where revoked_at is null;
create index on continuity.tasks (owner_id, profile_scope, created_at);
alter table continuity.invitations enable row level security;
alter table continuity.tasks enable row level security;
alter table continuity.events enable row level security;

-- Individually owned snapshots are shared through the authorised RPC only.
create function continuity.active_family(owner uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id=owner and p.plan='family'
      and (p.grace_period_ends_at > now()
        or (p.grace_period_ends_at is null and (p.renewal_date is null or p.renewal_date >= (now() at time zone 'Asia/Kuala_Lumpur')::date)))
  );
$$;

create function continuity.snapshot(owner uuid, scope text, chosen jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(item.key, left(btrim(item.value), 480)), '{}'::jsonb)
  from public.family_packs p
  cross join lateral jsonb_each_text(p.sections || jsonb_build_object(
    'dependants', coalesce(p.sections->'dependants', p.sections->'spouse_dependants'),
    'actions', coalesce(p.sections->'actions', p.sections->'immediate_action_checklist'),
    'instructions', coalesce(p.sections->'instructions', p.sections->'personal_instructions')
  )) item
  where p.owner_id=owner and p.profile_scope=scope and p.deleted_at is null
    and (case when scope='owner' then p.family_member_id is null else p.family_member_id::text=scope end)
    and item.key in ('emergency','documents','actions','owner','dependants','trusted','protection','claims','assets','commitments','employer','medical','professionals','instructions')
    and jsonb_typeof(chosen)='array' and chosen ? item.key and btrim(item.value)<>'';
$$;

create function continuity.run(operation text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_email text;
  scope text := coalesce(args->>'scope','owner');
  invite continuity.invitations%rowtype;
  task continuity.tasks%rowtype;
  token text;
  selected jsonb;
  name text;
  email text;
  expiry timestamptz;
  task_kind text;
  template text[];
  action_name text;
begin
  select lower(u.email) into actor_email from auth.users u
  where u.id=actor and u.email_confirmed_at is not null and u.is_anonymous is not true;
  if actor_email is null or actor_email='demo@vitala-amanah.app' then
    raise exception 'Use a private account with a verified email to manage Family Pack access.';
  end if;

  if operation='owner' then
    return jsonb_build_object(
      'invitations', coalesce((
        select jsonb_agg(
          (to_jsonb(i)-'token_hash'-'owner_id'-'recipient_id'-'revoked_at')
          || jsonb_build_object('status', case when i.revoked_at is not null then 'revoked'
            when i.expires_at<=now() then 'expired' when i.accepted_at is null then 'pending' else 'active' end)
          order by i.created_at desc
        ) from continuity.invitations i where i.owner_id=actor and i.profile_scope=scope
      ), '[]'::jsonb),
      'tasks', coalesce((select jsonb_agg(to_jsonb(t)-'owner_id' order by t.created_at,t.id)
        from continuity.tasks t where t.owner_id=actor and t.profile_scope=scope), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc) from (
        select h.invitation_id,h.kind,h.created_at from continuity.events h
        join continuity.invitations i on i.id=h.invitation_id
        where i.owner_id=actor and i.profile_scope=scope order by h.created_at desc limit 30
      ) e), '[]'::jsonb),
      'enabled', continuity.active_family(actor)
    );
  end if;

  if operation='inbox' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'owner_name',coalesce(p.full_name,'Family member'),'expires_at',i.expires_at) order by i.accepted_at desc)
      from continuity.invitations i join public.profiles p on p.id=i.owner_id
      where i.recipient_id=actor and i.recipient_email=actor_email and i.accepted_at is not null
        and i.revoked_at is null and i.expires_at>now() and continuity.active_family(i.owner_id)), '[]'::jsonb);
  end if;

  if operation='accept' then
    token := args->>'token';
    if token is null or token !~ '^[0-9a-f]{64}$' then raise exception 'This invitation link is invalid.'; end if;
    update continuity.invitations i
    set token_hash=null, recipient_id=actor, accepted_at=now()
    where i.token_hash=sha256(convert_to(token,'UTF8')) and i.recipient_email=actor_email
      and i.recipient_id is null and i.revoked_at is null and i.expires_at>now() and continuity.active_family(i.owner_id)
    returning * into invite;
    if invite.id is null then raise exception 'This invitation is unavailable. Check that you signed in with the invited email.'; end if;
    insert into continuity.events(invitation_id,kind) values(invite.id,'accepted');
    return jsonb_build_object('id',invite.id);
  end if;

  if operation in ('open','test') or (operation='update_task' and args ? 'shareId') then
    select * into invite from continuity.invitations i
    where i.id=coalesce(args->>'shareId',args->>'id')::uuid and i.recipient_id=actor
      and i.recipient_email=actor_email and i.accepted_at is not null and i.revoked_at is null
      and i.expires_at>now() and continuity.active_family(i.owner_id) for update;
    if invite.id is null then raise exception 'This Family Pack is unavailable.'; end if;
    if operation='update_task' then
      if not invite.allow_tasks or coalesce(args->>'status','') not in ('open','in_progress','done') then raise exception 'This task cannot be updated.'; end if;
      update continuity.tasks set status=args->>'status',updated_at=now()
      where id=(args->>'id')::uuid and assignee_id=invite.id
        and owner_id=invite.owner_id and profile_scope=invite.profile_scope returning * into task;
      if task.id is null then raise exception 'This task is not assigned to you.'; end if;
      return jsonb_build_object('id',task.id);
    end if;
    if operation='test' and invite.tested_at is null then
      update continuity.invitations set tested_at=now() where id=invite.id;
      insert into continuity.events(invitation_id,kind) values(invite.id,'tested');
    end if;
    if operation='open' and (invite.last_accessed_at is null or invite.last_accessed_at<now()-interval '5 minutes') then
      update continuity.invitations set last_accessed_at=now() where id=invite.id;
      insert into continuity.events(invitation_id,kind) values(invite.id,'opened');
    end if;
    return jsonb_build_object('id',invite.id,'recipient_name',invite.recipient_name,
      'owner_name', (select coalesce(p.full_name,'Family member') from public.profiles p where p.id=invite.owner_id),
      'expires_at',invite.expires_at,'sections',invite.sections,'allow_tasks',invite.allow_tasks,
      'tested_at',coalesce(invite.tested_at,case when operation='test' then now() end),
      'tasks',case when invite.allow_tasks then coalesce((
        select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'kind',t.kind,'status',t.status,
          'assignee_id',case when t.assignee_id=invite.id then invite.id end,'updated_at',t.updated_at)
          order by t.created_at,t.id)
        from continuity.tasks t where t.owner_id=invite.owner_id and t.profile_scope=invite.profile_scope
      ),'[]'::jsonb) else '[]'::jsonb end);
  end if;

  if operation='revoke' then
    update continuity.invitations set revoked_at=now(),token_hash=null,sections='{}'::jsonb
    where id=(args->>'id')::uuid and owner_id=actor and revoked_at is null returning * into invite;
    if invite.id is null then raise exception 'This invitation is already unavailable.'; end if;
    update continuity.tasks set assignee_id=null,updated_at=now() where assignee_id=invite.id;
    insert into continuity.events(invitation_id,kind) values(invite.id,'revoked');
    return jsonb_build_object('id',invite.id);
  end if;

  if not continuity.active_family(actor) then raise exception 'A current Family plan is required for sharing and shared tasks.'; end if;
  if scope<>'owner' and not exists (
    select 1 from public.household_members h where h.id::text=scope and h.managed_by=actor
      and h.deleted_at is null and (h.user_id is null or h.user_id=actor)
  ) then raise exception 'This family workspace is unavailable.'; end if;

  if operation in ('create','publish','rotate') then
    if operation<>'create' then
      select * into invite from continuity.invitations i where i.id=(args->>'id')::uuid and i.owner_id=actor
        and i.profile_scope=scope and i.revoked_at is null and i.expires_at>now() for update;
      if invite.id is null then raise exception 'This invitation is unavailable.'; end if;
    end if;
    if operation in ('create','publish') then
      selected := continuity.snapshot(actor,scope,args->'sections');
      if selected='{}'::jsonb then raise exception 'Save your Family Pack and select at least one completed section.'; end if;
    end if;
    if operation='create' then
      perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
      if (select count(*) from continuity.invitations i where i.owner_id=actor and i.revoked_at is null and i.expires_at>now())>=25
        then raise exception 'Revoke an existing invitation before adding another trusted contact.'; end if;
      name := btrim(coalesce(args->>'name',''));
      email := lower(btrim(coalesce(args->>'email','')));
      expiry := (args->>'expiry')::timestamptz;
      if char_length(name) not between 1 and 100 or char_length(email)>254
        or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or email=actor_email then
        raise exception 'Enter a trusted person and a different email address.';
      end if;
      if expiry is null or expiry<=now() or expiry>now()+interval '366 days' then raise exception 'Choose an expiry within the next year.'; end if;
      token := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
      insert into continuity.invitations(owner_id,profile_scope,recipient_name,recipient_email,expires_at,sections,allow_tasks,token_hash)
      values (actor,scope,name,email,expiry,selected,coalesce((args->>'allowTasks')::boolean,false),sha256(convert_to(token,'UTF8')))
      returning * into invite;
      action_name:='created';
    elsif operation='rotate' then
      if invite.accepted_at is not null then raise exception 'This invitation has already been accepted.'; end if;
      token := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
      update continuity.invitations set token_hash=sha256(convert_to(token,'UTF8')) where id=invite.id;
      action_name:='link_refreshed';
    else
      update continuity.invitations set sections=selected, allow_tasks=coalesce((args->>'allowTasks')::boolean,false),tested_at=null where id=invite.id;
      if not coalesce((args->>'allowTasks')::boolean,false) then
        update continuity.tasks set assignee_id=null,updated_at=now() where assignee_id=invite.id;
      end if;
      action_name:='pack_updated';
    end if;
    insert into continuity.events(invitation_id,kind) values(invite.id,action_name);
    return jsonb_build_object('id',invite.id,'token',token);
  end if;

  if operation in ('seed_tasks','add_task') then
    task_kind := args->>'kind';
    if coalesce(task_kind,'') not in ('admission','bereavement') then raise exception 'Choose a checklist first.'; end if;
    if operation='seed_tasks' then
      template := case when task_kind='admission' then array[
        'Confirm who will be the family''s main contact','Locate the insurance or takaful details',
        'Arrange transport, care for dependants and household commitments','Ask the insurer or benefits administrator what documents are needed'
      ] else array[
        'Agree on who will coordinate the family','Locate originals and contact the relevant professional',
        'Check for policies or certificates through Semak Kasih','Check eGUMIS and record any follow-up'
      ] end;
      insert into continuity.tasks(owner_id,profile_scope,kind,title,template_key)
      select actor,scope,task_kind,entry.title,entry.ordinal from unnest(template) with ordinality entry(title,ordinal)
      on conflict (owner_id,profile_scope,kind,template_key) do nothing;
      return jsonb_build_object('ok',true);
    end if;
    name := btrim(coalesce(args->>'title',''));
    if char_length(name) not between 1 and 240 then raise exception 'Enter a task of up to 240 characters.'; end if;
    insert into continuity.tasks(owner_id,profile_scope,kind,title) values(actor,scope,task_kind,name) returning * into task;
  elsif operation='update_task' then
    if args ? 'assignee' and args->>'assignee' is not null then
      select * into invite from continuity.invitations i where i.id=(args->>'assignee')::uuid
        and i.owner_id=actor and i.profile_scope=scope and i.allow_tasks and i.revoked_at is null and i.expires_at>now() for update;
      if invite.id is null then raise exception 'Choose a current recipient with checklist access.'; end if;
    end if;
    if args ? 'status' and coalesce(args->>'status','') not in ('open','in_progress','done') then raise exception 'Choose a valid status.'; end if;
    update continuity.tasks set
      assignee_id=case when args ? 'assignee' then invite.id else assignee_id end,
      status=coalesce(args->>'status',status), updated_at=now()
    where id=(args->>'id')::uuid and owner_id=actor and profile_scope=scope returning * into task;
  elsif operation='remove_task' then
    delete from continuity.tasks where id=(args->>'id')::uuid and owner_id=actor and profile_scope=scope returning * into task;
  end if;
  if task.id is null then raise exception 'This action or task is unavailable.'; end if;
  return jsonb_build_object('id',task.id);
end;
$$;

create function public.family_continuity(operation text, args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select continuity.run(operation,args);
$$;
revoke all on all functions in schema continuity from public, anon, authenticated;
grant execute on function continuity.run(text,jsonb) to authenticated;
revoke all on function public.family_continuity(text,jsonb) from public, anon, authenticated;
grant execute on function public.family_continuity(text,jsonb) to authenticated;

create trigger contacts_continuity_updated_at before update on public.contacts
  for each row execute function public.touch_updated_at();
