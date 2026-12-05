import type { Actor, Database } from "./runtime";

export async function ownerAdmin(db: Database, actor: Actor) {
  const role = await db.prepare("SELECT role FROM admin_roles WHERE user_id=? AND role='owner'").bind(actor.id).first();
  return Boolean(role || (actor.email && actor.email === process.env.VITALA_OWNER_EMAIL?.trim().toLowerCase()));
}

export async function lifetimeOwnerPlan(db: Database, userId: string): Promise<"pro" | "family" | null> {
  const entitlement = await db.prepare(`SELECT plan FROM subscriptions WHERE owner_id=? AND id='owner-lifetime-'||plan||'-'||owner_id
    AND plan IN ('pro','family') AND status='active' AND current_period_end IS NULL AND stripe_customer_id IS NULL
    ORDER BY CASE WHEN plan='family' THEN 0 ELSE 1 END LIMIT 1`).bind(userId).first();
  return entitlement?.plan ?? null;
}
