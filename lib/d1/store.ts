import { tableColumns } from "./columns";
import type { Actor, Database, Row, Scalar } from "./runtime";
import type { Query } from "./query";

const writable = new Set([
  "assets","liabilities","policies","contacts","legacy_records","reminders","retirement_profiles",
  "family_packs","claims","document_records","professionals","audit_events","privacy_preferences","account_requests","household_members",
]);
const readonly = new Set(["payment_records","subscriptions","report_events","notifications"]);
const profileFields = new Set(["full_name","account_type","primary_goal","onboarding_complete"]);
const locked = new Set(["id","owner_id","managed_by","user_id","created_at","updated_at","is_demo","visibility","household_id"]);
const upsertKeys: Record<string,string[]> = {
  profiles: ["id"], privacy_preferences:["owner_id"], family_packs:["owner_id","profile_scope"],
  retirement_profiles:["owner_id","profile_scope"],
};

export class WorkspaceError extends Error {
  constructor(message: string, readonly code = "P0001") { super(message); }
}

export function parseRow(table: string, row: Row) {
  for (const [column, value] of Object.entries(row)) {
    if (value === null) continue;
    const type = tableColumns[table]?.[column];
    if (type === "json") row[column] = JSON.parse(String(value));
    if (type === "boolean") row[column] = Boolean(value);
  }
  return row;
}

function field(table: string, column: string) {
  if (!Object.hasOwn(tableColumns[table] ?? {}, column)) throw new WorkspaceError("Invalid workspace field.");
  return column;
}

function valueFor(table: string, key: string, value: unknown): Scalar {
  const kind = tableColumns[table][key];
  if (value == null) return null;
  if (kind === "json") {
    const json = JSON.stringify(value);
    if (json.length > 32000) throw new WorkspaceError("This record is too long.");
    return json;
  }
  if (kind === "boolean") {
    if (typeof value !== "boolean" && value !== 0 && value !== 1) throw new WorkspaceError("Invalid true or false value.");
    return value ? 1 : 0;
  }
  if (kind === "number" || kind === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value) || (kind === "integer" && !Number.isInteger(value))) {
      throw new WorkspaceError("Invalid number.");
    }
    return value;
  }
  if (typeof value !== "string" || value.length > 16000) throw new WorkspaceError("Invalid text value.");
  return value;
}

export async function queryWorkspace(db: Database, actor: Actor, query: Query, internal: boolean) {
  const { table, action, filters, payload = {} } = query;
  const profile = table === "profiles";
  const isMember = table === "household_members";
  const ownerCol = profile ? "id" : isMember ? "managed_by" : "owner_id";
  if (!profile && !writable.has(table) && !readonly.has(table)) throw new WorkspaceError("Invalid workspace table.");
  if (!["select","insert","update","upsert","delete"].includes(action)) throw new WorkspaceError("Invalid operation.");
  if (action !== "select") {
    if (readonly.has(table) && !(internal && table==="report_events" && action==="insert")) throw new WorkspaceError("This section is read-only.");
    if (profile && action !== "upsert" && action !== "update") throw new WorkspaceError("Invalid profile operation.");
    if (["audit_events","account_requests"].includes(table) && action !== "insert") throw new WorkspaceError("This section is read-only.");
  }
  const fields = query.fields === "*" ? "*" : query.fields.split(",").map(name => field(table,name.trim())).join(",");
  const selectFilters = [ownerCol+"=?"];
  if(isMember&&action!=="select")selectFilters.push("role<>'owner'");
  const values: Scalar[] = [actor.id];
  if (!Array.isArray(filters) || filters.length > 18) throw new WorkspaceError("Invalid record filters.");
  for (const filter of filters) {
    const name = field(table,filter.column);
    if (filter.op === "is" || filter.op === "not") {
      if (filter.value === null) selectFilters.push(name+(filter.op==="not"?" IS NOT NULL":" IS NULL"));
      else if (filter.op==="is"&&typeof filter.value==="boolean") {
        selectFilters.push(name+"=?"); values.push(filter.value?1:0);
      } else throw new WorkspaceError("Invalid record filter.");
    } else if (filter.op === "eq") {
      selectFilters.push(name+"=?"); values.push(valueFor(table,name,filter.value));
    } else if (filter.op === "in" && Array.isArray(filter.value) && filter.value.length > 0 && filter.value.length <= 25) {
      selectFilters.push(name+" IN ("+filter.value.map(()=>"?").join(",")+")");
      values.push(...filter.value.map(item=>valueFor(table,name,item)));
    } else throw new WorkspaceError("Invalid record filter.");
  }
  const where = selectFilters.join(" AND ");
  let sql: string;
  let args = values;
  if (action === "select") {
    const order = query.order ? " ORDER BY "+field(table,query.order.column)+(query.order.ascending===false?" DESC":" ASC") : "";
    const limit = Math.min(500,Math.max(1,Number.isInteger(query.limit)?query.limit!:500));
    sql="SELECT "+fields+" FROM "+table+" WHERE "+where+order+" LIMIT "+limit;
  } else if (action === "delete") {
    if (filters.length===0) throw new WorkspaceError("Choose a record to delete.");
    sql="DELETE FROM "+table+" WHERE "+where+" RETURNING "+fields;
  } else {
    if (!payload || typeof payload!=="object" || Array.isArray(payload)) throw new WorkspaceError("Invalid record.");
    const write:Record<string,unknown> = {};
    for (const [key,item] of Object.entries(payload)) {
      field(table,key);
      if (profile ? profileFields.has(key) : !locked.has(key)) write[key]=item;
    }
    if (table==="professionals") { delete write.is_directory_demo; delete write.application_status; delete write.registration_details; }
    if (table==="account_requests") { delete write.status; delete write.completed_at; }
    if (table==="household_members") {
      delete write.role;
      const owner=await db.prepare("SELECT household_id FROM profiles WHERE id=?").bind(actor.id).first();
      if (!owner?.household_id) throw new WorkspaceError("Create a family workspace first.");
      if (action!=="update") write.household_id=owner.household_id;
    }
    if (Object.hasOwn(write,"family_member_id") && write.family_member_id) {
      const member=await db.prepare("SELECT id FROM household_members WHERE id=? AND managed_by=? AND deleted_at IS NULL")
        .bind(String(write.family_member_id),actor.id).first();
      if (!member) throw new WorkspaceError("Choose one of your managed profiles.");
    }
    if (["family_packs","retirement_profiles"].includes(table) && write.profile_scope) {
      if (write.profile_scope!=="owner" && write.profile_scope!==write.family_member_id) throw new WorkspaceError("Choose one of your managed profiles.");
    }
    if(profile)write.email=actor.email;
    if (action !== "update") write[ownerCol]=actor.id;
    else if (filters.length===0) throw new WorkspaceError("Choose a record to update.");
    const canReview = table === "contacts" || table === "policies";
    const reviewOnly = action === "update" && canReview && Object.keys(write).length === 1
      && Object.hasOwn(write, "last_reviewed_at");
    if (action === "update" && canReview && !reviewOnly && Object.keys(write).length) write.last_reviewed_at = null;
    if (!reviewOnly && tableColumns[table].updated_at) write.updated_at=new Date().toISOString();
    const keys=Object.keys(write);
    if (!keys.length) throw new WorkspaceError("There are no changes to save.");
    args=keys.map(key=>valueFor(table,key,write[key]));
    if (action === "update") {
      sql="UPDATE "+table+" SET "+keys.map(key=>key+"=?").join(",")+" WHERE "+where+" RETURNING "+fields;
      args.push(...values);
    } else {
      const reserved=action==="upsert"?upsertKeys[table]:null;
      if (action==="upsert"&&!reserved) throw new WorkspaceError("This record cannot be upserted.");
      sql="INSERT INTO "+table+" ("+keys.join(",")+") VALUES ("+keys.map(()=>"?").join(",")+")";
      if (reserved) sql+=" ON CONFLICT ("+reserved.join(",")+") DO UPDATE SET "+keys.filter(k=>!reserved.includes(k)).map(key=>key+"=excluded."+key).join(",");
      sql+=" RETURNING "+fields;
    }
  }
  const result=await db.prepare(sql).bind(...args).all();
  const rows=result.results.map(row=>parseRow(table,row));
  if (query.cardinality) {
    if (rows.length>1 || (query.cardinality==="single"&&rows.length!==1)) throw new WorkspaceError("Record unavailable.","PGRST116");
    return rows[0]??null;
  }
  return rows;
}
