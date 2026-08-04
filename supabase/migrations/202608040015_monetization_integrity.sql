-- Monetization integrity: clients may edit personal profile fields, but never
-- grant themselves paid access or mutate provider-controlled billing state.
create or replace function public.protect_profile_entitlements()
returns trigger language plpgsql set search_path=public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.plan is distinct from old.plan or
    new.billing_cycle is distinct from old.billing_cycle or
    new.renewal_date is distinct from old.renewal_date or
    new.grace_period_ends_at is distinct from old.grace_period_ends_at or
    new.stripe_customer_id is distinct from old.stripe_customer_id or
    new.storage_used_bytes is distinct from old.storage_used_bytes or
    new.record_count is distinct from old.record_count
  ) then
    raise exception 'Billing entitlements can only be changed by a verified server process';
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_entitlements on public.profiles;
create trigger protect_profile_entitlements before update on public.profiles
for each row execute function public.protect_profile_entitlements();

create table if not exists public.payment_webhook_events (
  id text primary key,
  provider text not null check (provider in ('stripe','toyyibpay')),
  event_type text not null,
  processed_at timestamptz not null default now()
);
alter table public.payment_webhook_events enable row level security;
-- No browser-facing policies: only service-role server functions may access it.

create or replace function public.enforce_free_record_limits()
returns trigger language plpgsql security definer set search_path=public as $$
declare current_plan text; used integer; maximum integer;
begin
  select plan into current_plan from public.profiles where id=new.owner_id;
  if coalesce(current_plan,'free') <> 'free' then return new; end if;
  if tg_table_name in ('assets','liabilities') then
    select (select count(*) from public.assets where owner_id=new.owner_id)
         + (select count(*) from public.liabilities where owner_id=new.owner_id) into used;
    maximum := 10;
  elsif tg_table_name='policies' then
    select count(*) into used from public.policies where owner_id=new.owner_id; maximum := 3;
  elsif tg_table_name='contacts' then
    select count(*) into used from public.contacts where owner_id=new.owner_id; maximum := 2;
  elsif tg_table_name='document_records' then
    select count(*) into used from public.document_records where owner_id=new.owner_id and deleted_at is null; maximum := 5;
  else return new;
  end if;
  if used >= maximum then
    raise exception 'Free plan limit reached for %. Upgrade to preserve this work and add more.', tg_table_name;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['assets','liabilities','policies','contacts','document_records'] loop
    execute format('drop trigger if exists enforce_free_record_limits on public.%I',t);
    execute format('create trigger enforce_free_record_limits before insert on public.%I for each row execute function public.enforce_free_record_limits()',t);
  end loop;
end $$;

comment on table public.payment_webhook_events is 'Idempotency ledger populated only after provider signature verification.';
comment on function public.protect_profile_entitlements() is 'Prevents browser clients from self-granting paid access.';

create or replace function public.process_billing_grace_expiry()
returns jsonb language plpgsql security definer set search_path=public as $$
declare expired_count integer := 0;
begin
  update public.profiles
  set plan='free', renewal_date=null, grace_period_ends_at=null, updated_at=now()
  where grace_period_ends_at is not null and grace_period_ends_at <= now() and plan <> 'free';
  get diagnostics expired_count = row_count;
  update public.subscriptions set status='expired', updated_at=now()
  where grace_period_ends_at is not null and grace_period_ends_at <= now() and status not in ('active','trialing','expired');
  return jsonb_build_object('expired',expired_count,'processed_at',now());
end $$;
revoke all on function public.process_billing_grace_expiry() from public;
grant execute on function public.process_billing_grace_expiry() to service_role;
