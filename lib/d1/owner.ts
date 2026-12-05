import type { Actor, Database } from "./runtime";

export async function ownerAdmin(db: Database, actor: Actor) {
  const role = await db.prepare("SELECT role FROM admin_roles WHERE user_id=? AND role='owner'").bind(actor.id).first();
  return Boolean(role || (actor.email && actor.email === process.env.VITALA_OWNER_EMAIL?.trim().toLowerCase()));
}

export async function hasLifetimePro(db: Database, userId: string) {
  return Boolean(await db.prepare(`SELECT id FROM subscriptions WHERE owner_id=? AND id='owner-lifetime-pro-'||owner_id
    AND plan='pro' AND status='active' AND current_period_end IS NULL AND stripe_customer_id IS NULL`).bind(userId).first());
}
