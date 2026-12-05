import type { Actor, Database } from "./runtime";
import { ownerAdmin } from "./owner";
import { BILLING_PLANS, FOUNDING_PLANS, billingOffers, isBillingCycle, isPaidPlan } from "@/lib/billing/plans";
import { reconcile } from "./billing";
import { WorkspaceError } from "./store";

export async function adminCommand(db:Database,actor:Actor,name:string,args:Record<string,unknown>){
  if(!(await ownerAdmin(db,actor)))throw new WorkspaceError("Owner access required.","403");
  const now=new Date().toISOString();
  if(name==="admin_package_grants_data")return (await db.prepare(`SELECT g.*,p.email FROM admin_package_grants g
    JOIN profiles p ON p.id=g.owner_id ORDER BY g.created_at DESC LIMIT 200`).all()).results;
  if(name==="admin_operations_dashboard"){
    const search="%"+String(args.search_text??"").trim().slice(0,100)+"%";
    const last30 = new Date(Date.now()-30*86400000).toISOString();
    const [users,payments,subscriptions,feedback,requests,professionals,actions,metrics,monthly,recurring]=await Promise.all([
      db.prepare(`SELECT id,email,full_name,plan,billing_cycle,account_type,created_at,1 AS email_verified,renewal_date,grace_period_ends_at,
        storage_used_bytes,(SELECT COUNT(*) FROM assets WHERE owner_id=profiles.id)+(SELECT COUNT(*) FROM liabilities WHERE owner_id=profiles.id) AS record_count,
        (SELECT COUNT(*) FROM household_members WHERE managed_by=profiles.id AND deleted_at IS NULL) AS household_members,
        (SELECT COUNT(*) FROM payment_records WHERE owner_id=profiles.id) AS payments,
        COALESCE((SELECT SUM(amount_sen) FROM payment_records WHERE owner_id=profiles.id AND status='paid'),0) AS paid_sen,
        (SELECT status FROM subscriptions WHERE owner_id=profiles.id ORDER BY updated_at DESC LIMIT 1) AS subscription_status
        FROM profiles WHERE COALESCE(email,'') LIKE ? OR COALESCE(full_name,'') LIKE ? ORDER BY created_at DESC LIMIT 200`).bind(search,search).all(),
      db.prepare("SELECT r.*,p.email FROM payment_records r JOIN profiles p ON p.id=r.owner_id ORDER BY r.created_at DESC LIMIT 500").all(),
      db.prepare("SELECT s.*,p.email FROM subscriptions s JOIN profiles p ON p.id=s.owner_id ORDER BY s.created_at DESC LIMIT 500").all(),
      db.prepare("SELECT f.*,p.email FROM feedback_submissions f JOIN profiles p ON p.id=f.owner_id ORDER BY f.created_at DESC LIMIT 100").all(),
      db.prepare("SELECT r.*,p.email FROM account_requests r JOIN profiles p ON p.id=r.owner_id ORDER BY r.created_at DESC LIMIT 200").all(),
      db.prepare("SELECT id,name,organisation,category,registration_details,licence_expiry,application_status,created_at FROM professionals WHERE is_directory_demo=1 ORDER BY created_at DESC LIMIT 150").all(),
      db.prepare("SELECT a.*,p.email AS admin_email FROM admin_action_events a LEFT JOIN profiles p ON p.id=a.admin_id ORDER BY a.created_at DESC LIMIT 100").all(),
      db.prepare(`SELECT (SELECT COUNT(*) FROM profiles) AS users,(SELECT COUNT(*) FROM profiles WHERE created_at>=?) AS new_users_30d,
        (SELECT COUNT(*) FROM profiles WHERE plan='free') AS free_users,(SELECT COUNT(*) FROM profiles WHERE plan='pro') AS pro_users,
        (SELECT COUNT(*) FROM profiles WHERE plan='family') AS family_users,(SELECT COUNT(*) FROM subscriptions WHERE status IN ('active','trialing')) AS active_subscriptions,
        (SELECT COALESCE(SUM(amount_sen),0) FROM payment_records WHERE status='paid' AND LOWER(currency)='myr') AS collected_sen,
        (SELECT COUNT(*) FROM payment_records WHERE status='paid' AND amount_sen>0 AND LOWER(currency)='myr') AS paid_orders,
        (SELECT COALESCE(SUM(amount_sen),0) FROM payment_records WHERE status='paid' AND LOWER(currency)='myr' AND COALESCE(paid_at,created_at)>=?) AS collected_30d_sen,
        (SELECT COUNT(*) FROM payment_records WHERE status='failed') AS failed_payments,
        (SELECT COALESCE(SUM(amount_sen),0) FROM payment_records WHERE status='failed') AS failed_amount_sen,
        (SELECT COUNT(*) FROM launch_offer_claims WHERE status='active' AND ends_at>?) AS active_trials,
        (SELECT COUNT(*) FROM launch_offer_claims WHERE status='active' AND ends_at>? AND ends_at<=?) AS trials_expiring_14d,
        (SELECT COUNT(*) FROM report_events) AS reports_generated,(SELECT COUNT(*) FROM feedback_submissions) AS feedback_received,
        (SELECT COUNT(*) FROM account_requests WHERE status='requested') AS open_requests,
        ((SELECT COUNT(*) FROM assets)+(SELECT COUNT(*) FROM liabilities)) AS records,0 AS storage_bytes,0 AS professional_applications`).bind(
          last30,last30,now,now,new Date(Date.now()+14*86400000).toISOString()).first(),
      db.prepare(`SELECT strftime('%Y-%m',COALESCE(paid_at,created_at),'+8 hours') AS month,
        SUM(amount_sen) AS collected_sen,COUNT(*) AS payments FROM payment_records
        WHERE status='paid' AND amount_sen>0 AND LOWER(currency)='myr'
          AND strftime('%Y-%m',COALESCE(paid_at,created_at),'+8 hours')>=strftime('%Y-%m',?,'+8 hours','start of month','-5 months')
        GROUP BY month ORDER BY month`).bind(now).all(),
      db.prepare("SELECT DISTINCT owner_id,plan,billing_cycle,price_id FROM subscriptions WHERE status='active' AND stripe_customer_id IS NOT NULL AND current_period_end>?").bind(now).all(),
    ]);
    const mrr_sen=recurring.results.reduce((sum,row)=>{
      if(!isPaidPlan(row.plan)||!isBillingCycle(row.billing_cycle)||!row.price_id)return sum;
      const standard=BILLING_PLANS[row.plan][row.billing_cycle],founding=FOUNDING_PLANS[row.plan];
      if(row.billing_cycle==="annual"&&row.price_id===process.env[founding.env])return sum+founding.amountSen/12;
      return row.price_id===process.env[standard.env]?sum+standard.amountSen/(row.billing_cycle==="annual"?12:1):sum;
    },0);
    const checkout=Object.values(billingOffers()).some(plan=>Object.values(plan).some(offer=>offer.enabled));
    return {generated_at:now,metrics:{...metrics,mrr_sen:Math.round(mrr_sen),paid_subscribers:new Set(recurring.results.map(row=>row.owner_id)).size},
      checkout, stripe_test_mode:/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY??""), monthly:monthly.results,
      users:users.results,payments:payments.results,subscriptions:subscriptions.results,
      feedback:feedback.results,requests:requests.results,professionals:professionals.results,actions:actions.results};
  }
  const audit=(action:string,type:string,id:string,previous:string|null,next:string|null)=>db.prepare(`INSERT INTO admin_action_events(admin_id,action,target_type,target_id,previous_status,new_status)
    VALUES(?,?,?,?,?,?)`).bind(actor.id,action,type,id,previous,next);
  if(name==="admin_update_request"||name==="admin_update_professional"){
    const request=name==="admin_update_request";
    const table=request?"account_requests":"professionals",column=request?"status":"application_status";
    const id=String(request?args.request_id:args.professional_id),next=String(args.new_status);
    const valid=request?["requested","in_progress","completed","rejected"]:["Pending review","Verified","Published","Rejected","Suspended"];
    if(!valid.includes(next))throw new WorkspaceError("Choose a valid status.");
    const row=await db.prepare(`SELECT ${column} AS status FROM ${table} WHERE id=?${request?"":" AND is_directory_demo=1"}`).bind(id).first();
    if(!row)throw new WorkspaceError("Record unavailable.");
    const update=request?db.prepare("UPDATE account_requests SET status=?,completed_at=? WHERE id=?").bind(next,next==="completed"?now:null,id)
      :db.prepare("UPDATE professionals SET application_status=? WHERE id=? AND is_directory_demo=1").bind(next,id);
    await db.batch([update,audit("update_status",table,id,row.status,next)]);
    return null;
  }
  const owner=String(args.target_user_id??"");
  const profile=await db.prepare("SELECT plan FROM profiles WHERE id=?").bind(owner).first();
  if(!profile)throw new WorkspaceError("Account unavailable.");
  if(name==="admin_grant_package"){
    const plan=String(args.package),time=Date.parse(String(args.access_ends_at)),reason=String(args.grant_reason??"").trim();
    if(!["pro","family"].includes(plan)||!Number.isFinite(time)||time<=Date.now()||time>Date.now()+366*86400000||reason.length<10||reason.length>500){
      throw new WorkspaceError("Choose a plan, end date and reason of at least 10 characters.");
    }
    const grant=crypto.randomUUID(),ending=new Date(time).toISOString();
    await db.batch([
      db.prepare("UPDATE subscriptions SET status='revoked' WHERE owner_id=? AND id LIKE 'admin-grant-%' AND status='active'").bind(owner),
      db.prepare("UPDATE admin_package_grants SET status='revoked',revoked_at=? WHERE owner_id=? AND status='active'").bind(now,owner),
      db.prepare("INSERT INTO admin_package_grants(id,owner_id,granted_by,plan,reason,ends_at) VALUES(?,?,?,?,?,?)").bind(grant,owner,actor.id,plan,reason,ending),
      db.prepare("INSERT INTO subscriptions(id,owner_id,status,plan,billing_cycle,current_period_end) VALUES(?,?,'active',?,'monthly',?)").bind("admin-grant-"+grant,owner,plan,ending),
      reconcile(db,owner,now),audit("grant_package","user",owner,profile.plan,plan),
    ]);
    return grant;
  }
  if(name==="admin_revoke_package"){
    const reason=String(args.revoke_reason??"").trim();
    if(reason.length<10||reason.length>500)throw new WorkspaceError("Enter a clear reason of at least 10 characters.");
    await db.batch([
      db.prepare("UPDATE subscriptions SET status='revoked' WHERE owner_id=? AND id LIKE 'admin-grant-%' AND status='active'").bind(owner),
      db.prepare("UPDATE admin_package_grants SET status='revoked',revoked_at=?,reason=? WHERE owner_id=? AND status='active'").bind(now,reason,owner),
      reconcile(db,owner,now),audit("revoke_package","user",owner,profile.plan,null),
    ]);
    return null;
  }
  throw new WorkspaceError("Invalid owner action.");
}
