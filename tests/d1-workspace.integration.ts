import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { claimTrial, applyStripe, expireAccess, availability, reconcile } from "../lib/d1/billing";
import { lifetimeOwnerPlan, ownerAdmin } from "../lib/d1/owner";
import { adminCommand } from "../lib/d1/admin-operations";
import { runContinuity } from "../lib/d1/continuity";
import { queryWorkspace } from "../lib/d1/store";
import type { Actor, Database, Statement, Scalar, Row } from "../lib/d1/runtime";
import type { Query } from "../lib/d1/query";

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
for(const file of fs.readdirSync("d1/migrations").sort())sqlite.exec(fs.readFileSync("d1/migrations/"+file,"utf8"));

function statement(sql:string,args:Scalar[]=[]):Statement {
  return {
    bind(...args) { return statement(sql,args); },
    async all(){return {results:sqlite.prepare(sql).all(...args) as Row[],meta:{changes:0}};},
    async first(){return sqlite.prepare(sql).get(...args) as Row ?? null;},
    async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}};},
  };
}
const db:Database={
  prepare:statement,
  async batch(commands){
    sqlite.exec("BEGIN");
    try{const result=[];for(const command of commands)result.push(await command.run());sqlite.exec("COMMIT");return result;}
    catch(error){sqlite.exec("ROLLBACK");throw error;}
  },
};
const actor=(id:number):Actor=>({id:"google:"+id,email:id+"@example.test",user_metadata:{},email_confirmed_at:"verified"});
const make=(parts:Partial<Query>):Query=>({kind:"table",table:"profiles",action:"upsert",fields:"*",filters:[],...parts});
for(let i=1;i<=22;i++)await queryWorkspace(db,actor(i),make({payload:{id:"google:999",full_name:"Sample "+i,onboarding_complete:true,plan:"family"}}),false);
assert.equal(sqlite.prepare("SELECT plan FROM profiles WHERE id=?").get(actor(1).id)?.plan,"free");
const saved=await queryWorkspace(db,actor(1),make({table:"assets",action:"insert",payload:{name:"Synthetic asset",category:"Savings",owner_id:actor(2).id}}),false);
assert.ok(Array.isArray(saved));
assert.equal(saved[0].owner_id,actor(1).id);
assert.deepEqual(await queryWorkspace(db,actor(2),make({table:"assets",action:"select",filters:[{op:"eq",column:"owner_id",value:actor(1).id}]}),false),[]);
await assert.rejects(queryWorkspace(db,actor(2),make({table:"payment_records",action:"insert",payload:{}}),false),/read-only/);

const contact = await queryWorkspace(db, actor(1), make({ table: "contacts", action: "insert", cardinality: "single",
  payload: { name: "Synthetic contact", role: "Emergency", relationship: "Sibling" } }), false);
assert.ok(contact && !Array.isArray(contact) && typeof contact.id === "string");
const markContact = make({ table: "contacts", action: "update", cardinality: "single",
  filters: [{ op: "eq", column: "id", value: contact.id }], payload: { last_reviewed_at: "2026-12-05T02:00:00.000Z" } });
await assert.rejects(queryWorkspace(db, actor(2), markContact, false), /Record unavailable/);
const reviewed = await queryWorkspace(db, actor(1), markContact, false);
assert.ok(reviewed && !Array.isArray(reviewed));
assert.equal(reviewed.last_reviewed_at, "2026-12-05T02:00:00.000Z");
assert.equal(reviewed.updated_at, contact.updated_at);
const changed = await queryWorkspace(db, actor(1), { ...markContact, payload: { phone: "0123456789" } }, false);
assert.ok(changed && !Array.isArray(changed));
assert.equal(changed.last_reviewed_at, null);

for(let i=1;i<=20;i++)await claimTrial(db,actor(i));
assert.equal((await availability(db)).remaining,0);
await assert.rejects(claimTrial(db,actor(21)),/All 20/);
assert.equal((await claimTrial(db,actor(1))).claim?.status,"active");

sqlite.prepare("UPDATE subscriptions SET current_period_end='2000-01-01T00:00:00.000Z' WHERE owner_id=?").run(actor(1).id);
sqlite.prepare("UPDATE launch_offer_claims SET ends_at='2000-01-01T00:00:00.000Z' WHERE owner_id=?").run(actor(1).id);
await expireAccess(db);
assert.equal(sqlite.prepare("SELECT plan FROM profiles WHERE id=?").get(actor(1).id)?.plan,"free");
const event={event_id:"evt_local",event_kind:"customer.subscription.created",event_at:new Date().toISOString(),
  info:{id:"sub_local",userId:actor(1).id,customer:"cus_local",status:"active",plan:"family",cycle:"annual",priceId:"price_local",
    periodEnd:new Date(Date.now()+365*86400000).toISOString()}};
assert.equal(await applyStripe(db,event),true);
assert.equal(await applyStripe(db,event),false);
await queryWorkspace(db,actor(1),make({table:"family_packs",payload:{profile_scope:"owner",sections:{emergency:"Call the sample contact",documents:"Private location"}}}),false);
const invite=await runContinuity(db,actor(1),"create",{name:"Sample 2",email:actor(2).email.toUpperCase(),sections:["emergency"],
  expiry:new Date(Date.now()+86400000).toISOString(),allowTasks:true});
assert.ok(invite && "token" in invite);
await assert.rejects(runContinuity(db,actor(3),"accept",{token:invite.token}),/unavailable/);
assert.deepEqual(await runContinuity(db,actor(2),"inbox",{}),[]);
await runContinuity(db,actor(2),"accept",{token:invite.token});
await assert.rejects(runContinuity(db,actor(2),"accept",{token:invite.token}),/unavailable/);
await assert.rejects(runContinuity(db,{...actor(3),email:actor(2).email},"open",{id:invite.id}),/unavailable/);
const open=await runContinuity(db,actor(2),"open",{id:invite.id});
assert.ok(open && "sections" in open && !("documents" in open.sections));
await runContinuity(db,actor(1),"seed_tasks",{kind:"bereavement"});
const dashboard=await runContinuity(db,actor(1),"owner",{});
assert.ok(dashboard && "tasks" in dashboard && dashboard.tasks.length>0);
const task=dashboard.tasks[0].id;
await runContinuity(db,actor(1),"update_task",{id:task,assignee:invite.id});
await runContinuity(db,actor(2),"update_task",{shareId:invite.id,id:task,status:"done"});
await runContinuity(db,actor(1),"revoke",{id:invite.id});
await assert.rejects(runContinuity(db,actor(2),"open",{id:invite.id}),/unavailable/);
const owner = actor(22);
assert.equal(await ownerAdmin(db, owner), false);
await assert.rejects(adminCommand(db, actor(21), "admin_operations_dashboard", {}), /Owner access required/);
sqlite.prepare("INSERT INTO admin_roles(user_id,role) VALUES(?,'owner')").run(owner.id);
sqlite.prepare("INSERT INTO subscriptions(id,owner_id,status,plan,billing_cycle) VALUES('owner-lifetime-pro-'||?,?,'active','pro','monthly')").run(owner.id,owner.id);
assert.equal(await ownerAdmin(db, owner), true);
assert.equal(await ownerAdmin(db, {...actor(21),email:owner.email}), false);
assert.equal(await lifetimeOwnerPlan(db, owner.id), "pro");
await reconcile(db,owner.id,new Date().toISOString()).run();
await expireAccess(db);
assert.deepEqual({...sqlite.prepare("SELECT plan,renewal_date FROM profiles WHERE id=?").get(owner.id)}, {plan:"pro",renewal_date:null});
sqlite.prepare("UPDATE subscriptions SET id='owner-lifetime-family-'||owner_id,plan='family' WHERE id='owner-lifetime-pro-'||?").run(owner.id);
await reconcile(db,owner.id,new Date().toISOString()).run();
await expireAccess(db);
assert.equal(await lifetimeOwnerPlan(db, owner.id), "family");
assert.deepEqual({...sqlite.prepare("SELECT plan,renewal_date FROM profiles WHERE id=?").get(owner.id)}, {plan:"family",renewal_date:null});
const familyOwner = await runContinuity(db, owner, "owner", {});
assert.ok(familyOwner && "enabled" in familyOwner && familyOwner.enabled);
const ownerDashboard=await adminCommand(db, owner, "admin_operations_dashboard", {});
assert.ok(ownerDashboard && typeof ownerDashboard === "object" && "metrics" in ownerDashboard);
assert.ok("paid_orders" in ownerDashboard.metrics);
assert.equal(ownerDashboard.metrics.paid_orders,0);
assert.ok("collected_sen" in ownerDashboard.metrics);
assert.equal(ownerDashboard.metrics.collected_sen,0);
assert.equal((await availability(db)).remaining,0);
console.log("D1 account isolation, trial capacity, Stripe replay safety and Family Pack sharing passed.");
sqlite.close();
