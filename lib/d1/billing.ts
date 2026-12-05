import type { Actor, Database, Row, Scalar } from "./runtime";
import { WorkspaceError } from "./store";

export async function availability(db: Database) {
  const count=await db.prepare("SELECT COUNT(*) AS claimed FROM continuity_founding_pro_placements").first();
  return {capacity:20,remaining:Math.max(0,20-Number(count?.claimed??0))};
}

export async function trialStatus(db: Database, actor: Actor) {
  const [open,profile,claim] = await Promise.all([
    availability(db),
    db.prepare("SELECT plan,onboarding_complete FROM profiles WHERE id=?").bind(actor.id).first(),
    db.prepare("SELECT ends_at,status FROM launch_offer_claims WHERE owner_id=?").bind(actor.id).first(),
  ]);
  return {...open,eligible:profile?.plan==="free"&&Boolean(profile.onboarding_complete)&&!claim,
    claim:claim?{...claim,plan:"pro",ends_on:new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(claim.ends_at)),
      status:claim.ends_at<=new Date().toISOString()?"expired":claim.status}:null};
}

export async function claimTrial(db: Database, actor: Actor) {
  try {
    await db.prepare(`INSERT INTO launch_offer_claims(owner_id,offer_code,ends_at)
      SELECT ?,'FOUNDING20_6MONTH_PRO',strftime('%Y-%m-%dT%H:%M:%fZ','now','+6 months','floor')
      WHERE NOT EXISTS(SELECT 1 FROM launch_offer_claims WHERE owner_id=?)`).bind(actor.id,actor.id).run();
  } catch (error) {
    const message=String(error);
    if(message.includes("All 20"))throw new WorkspaceError("All 20 Pro trial places have been claimed.");
    if(message.includes("finished setup"))throw new WorkspaceError("Only verified Free accounts that have finished setup can claim.");
    throw error;
  }
  return trialStatus(db,actor);
}

export function reconcile(db: Database, owner: string, now: string) {
  return db.prepare(`WITH current_plan AS (
    SELECT plan,billing_cycle,current_period_end,grace_period_ends_at FROM subscriptions
    WHERE owner_id=? AND ((status IN ('active','trialing') AND current_period_end>?) OR grace_period_ends_at>?
      OR (id='owner-lifetime-'||plan||'-'||owner_id AND plan IN ('pro','family') AND status='active' AND current_period_end IS NULL AND stripe_customer_id IS NULL))
    ORDER BY CASE WHEN id='owner-lifetime-family-'||owner_id THEN 0 WHEN id LIKE 'admin-grant-%' THEN 1
      WHEN stripe_customer_id IS NOT NULL AND plan='family' THEN 2
      WHEN id='owner-lifetime-pro-'||owner_id THEN 3 WHEN stripe_customer_id IS NOT NULL THEN 4 ELSE 5 END,
      current_period_end DESC LIMIT 1
  )
  UPDATE profiles SET plan=COALESCE((SELECT plan FROM current_plan),'free'),
    billing_cycle=COALESCE((SELECT billing_cycle FROM current_plan),'monthly'),
    renewal_date=date((SELECT current_period_end FROM current_plan),'+8 hours'),
    grace_period_ends_at=(SELECT grace_period_ends_at FROM current_plan),updated_at=? WHERE id=?`).bind(owner,now,now,now,owner);
}

export async function expireAccess(db: Database) {
  const now=new Date().toISOString();
  const rows=await db.prepare(`SELECT DISTINCT owner_id FROM subscriptions WHERE
      (status IN ('active','trialing') AND current_period_end<=?)
      OR (status NOT IN ('active','trialing','expired') AND grace_period_ends_at<=?) LIMIT 100`).bind(now,now).all();
  for(const row of rows.results){
    const owner=String(row.owner_id);
    await db.batch([
      db.prepare(`UPDATE subscriptions SET status='expired',grace_period_ends_at=NULL,updated_at=? WHERE owner_id=? AND
        ((status IN ('active','trialing') AND current_period_end<=?) OR (status NOT IN ('active','trialing','expired') AND grace_period_ends_at<=?))`).bind(now,owner,now,now),
      db.prepare("UPDATE launch_offer_claims SET status='expired' WHERE owner_id=? AND status='active' AND ends_at<=?").bind(owner,now),
      db.prepare("UPDATE admin_package_grants SET status='expired' WHERE owner_id=? AND status='active' AND ends_at<=?").bind(owner,now),
      reconcile(db,owner,now),
    ]);
  }
  return {processed:rows.results.length};
}

export async function applyStripe(db: Database, parameters: Record<string,unknown>) {
  const event=String(parameters.event_id), type=String(parameters.event_kind), arrived=String(parameters.event_at);
  const info=parameters.info as Row;
  const owner=String(info.userId??""),customer=String(info.customer??"");
  const found=await db.prepare("SELECT id FROM profiles WHERE id=?").bind(owner).first();
  if(!found)throw new WorkspaceError("Unknown billing account.");
  const now=new Date().toISOString(), cutoff=new Date(Date.parse(arrived)+30*86400000).toISOString();
  const statements=[db.prepare("INSERT INTO payment_webhook_events(id,provider,event_type) VALUES(?,'stripe',?)").bind(event,type)];
  if(customer)statements.push(db.prepare("UPDATE profiles SET stripe_customer_id=? WHERE id=?").bind(customer,owner));
  if(type.startsWith("customer.subscription.")){
    const args:Scalar[]=[String(info.id),owner,customer||null,String(info.status),String(info.plan),String(info.cycle),String(info.priceId),
      String(info.periodEnd),info.cancelAtEnd?1:0,["past_due","unpaid","canceled","paused"].includes(info.status)?cutoff:null,arrived];
    statements.push(db.prepare(`INSERT INTO subscriptions(id,owner_id,stripe_customer_id,status,plan,billing_cycle,price_id,current_period_end,
      cancel_at_period_end,grace_period_ends_at,stripe_event_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status,plan=excluded.plan,billing_cycle=excluded.billing_cycle,
      price_id=excluded.price_id,current_period_end=excluded.current_period_end,cancel_at_period_end=excluded.cancel_at_period_end,
      grace_period_ends_at=CASE WHEN excluded.grace_period_ends_at IS NULL THEN NULL ELSE COALESCE(subscriptions.grace_period_ends_at,excluded.grace_period_ends_at) END,
      stripe_event_at=excluded.stripe_event_at,updated_at=excluded.stripe_event_at
      WHERE subscriptions.owner_id=excluded.owner_id AND (subscriptions.stripe_event_at IS NULL OR subscriptions.stripe_event_at<=excluded.stripe_event_at)`).bind(...args));
    statements.push(reconcile(db,owner,now));
  }else if(type.startsWith("invoice.payment_")){
    const paid=type==="invoice.payment_succeeded";
    statements.push(db.prepare(`INSERT INTO payment_records(owner_id,provider,external_reference,amount_sen,currency,status,receipt_url,paid_at,stripe_event_at)
      VALUES(?,'stripe',?,?,?,?,?,?,?) ON CONFLICT(provider,external_reference) DO UPDATE SET amount_sen=excluded.amount_sen,status=excluded.status,
      receipt_url=excluded.receipt_url,paid_at=excluded.paid_at,stripe_event_at=excluded.stripe_event_at
      WHERE payment_records.owner_id=excluded.owner_id AND (payment_records.status<>'paid' OR excluded.status='paid')
      AND (payment_records.stripe_event_at IS NULL OR payment_records.stripe_event_at<=excluded.stripe_event_at)`).bind(
      owner,String(info.id),Number(info.amount),String(info.currency),paid?"paid":"failed",info.receipt??null,paid?arrived:null,arrived));
  }
  try{await db.batch(statements);}
  catch(error){if(String(error).includes("payment_webhook_events.id"))return false;throw error;}
  return true;
}
