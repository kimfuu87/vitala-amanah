import { checklistTemplates, readableSections } from "@/lib/continuity/pack";
import type { Actor, Database } from "./runtime";
import { parseRow, WorkspaceError } from "./store";

const eligible = `EXISTS(SELECT 1 FROM profiles p WHERE p.id=continuity_invitations.owner_id AND p.plan='family'
  AND (p.grace_period_ends_at>? OR (p.grace_period_ends_at IS NULL AND (p.renewal_date IS NULL OR p.renewal_date>=date(?,'+8 hours')))))`;
const statuses=new Set(["open","in_progress","done"]);
const taskKinds=new Set(["admission","bereavement"]);

async function digest(token:string){
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),byte=>byte.toString(16).padStart(2,"0")).join("");
}
function newToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,"0")).join("");}

export async function runContinuity(db:Database,actor:Actor,operation:string,args:Record<string,unknown>){
  const id=String(args.id??""),scope=String(args.scope??"owner"),owner=actor.id,now=new Date().toISOString();
  const recordEvent=(invite:string,kind:string)=>db.prepare("INSERT INTO continuity_events(invitation_id,kind) VALUES(?,?)").bind(invite,kind);
  const validRecipient=`recipient_id=? AND recipient_email=? AND accepted_at IS NOT NULL AND revoked_at IS NULL AND expires_at>? AND ${eligible}`;
  const validArgs=[owner,actor.email,now,now,now];
  const enabled=await db.prepare(`SELECT 1 FROM profiles WHERE id=? AND plan='family' AND
    (grace_period_ends_at>? OR (grace_period_ends_at IS NULL AND (renewal_date IS NULL OR renewal_date>=date(?,'+8 hours'))))`).bind(owner,now,now).first();

  if(operation==="owner"){
    const [grants,tasks,events]=await Promise.all([
      db.prepare(`SELECT id,profile_scope,recipient_name,recipient_email,sections,allow_tasks,expires_at,accepted_at,last_accessed_at,tested_at,
        CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at<=? THEN 'expired' WHEN accepted_at IS NULL THEN 'pending' ELSE 'active' END AS status
        FROM continuity_invitations WHERE owner_id=? AND profile_scope=? ORDER BY created_at DESC LIMIT 75`).bind(now,owner,scope).all(),
      db.prepare("SELECT id,title,kind,status,assignee_id,updated_at FROM continuity_tasks WHERE owner_id=? AND profile_scope=? ORDER BY created_at,id LIMIT 100").bind(owner,scope).all(),
      db.prepare(`SELECT e.invitation_id,e.kind,e.created_at FROM continuity_events e JOIN continuity_invitations i ON i.id=e.invitation_id
        WHERE i.owner_id=? AND i.profile_scope=? ORDER BY e.created_at DESC LIMIT 30`).bind(owner,scope).all(),
    ]);
    return {invitations:grants.results.map(row=>parseRow("continuity_invitations",row)),tasks:tasks.results,events:events.results,enabled:!!enabled};
  }
  if(operation==="inbox"){
    const rows=await db.prepare(`SELECT continuity_invitations.id, COALESCE((SELECT full_name FROM profiles p WHERE p.id=owner_id),'Family member') AS owner_name,expires_at
       FROM continuity_invitations WHERE ${validRecipient} ORDER BY accepted_at DESC LIMIT 40`).bind(...validArgs).all();
    return rows.results;
  }
  if(operation==="accept"){
    const token=String(args.token??"");
    if(!/^[a-f0-9]{64}$/.test(token))throw new WorkspaceError("This invitation link is invalid.");
    const hash=await digest(token);
    const invitation=await db.prepare(`UPDATE continuity_invitations SET token_hash=NULL,recipient_id=?,accepted_at=?
      WHERE token_hash=? AND recipient_email=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>? AND ${eligible} RETURNING id`)
      .bind(owner,now,hash,actor.email,now,now,now).first();
    if(!invitation)throw new WorkspaceError("This invitation is unavailable. Check the email address you signed in with.");
    await recordEvent(invitation.id,"accepted").run();
    return invitation;
  }
  if(operation==="open"||operation==="test"||(operation==="update_task"&&args.shareId)){
    const shareId=String(args.shareId??id);
    const invite=await db.prepare(`SELECT id,owner_id,profile_scope,recipient_name,expires_at,sections,allow_tasks,tested_at,last_accessed_at,
      COALESCE((SELECT full_name FROM profiles p WHERE p.id=owner_id),'Family member') AS owner_name
      FROM continuity_invitations WHERE id=? AND ${validRecipient}`).bind(shareId,...validArgs).first();
    if(!invite)throw new WorkspaceError("This Family Pack is unavailable.");
    if(operation==="update_task"){
      const status=String(args.status);
      if(!invite.allow_tasks||!statuses.has(status))throw new WorkspaceError("This task cannot be updated.");
      const task=await db.prepare(`UPDATE continuity_tasks SET status=?,updated_at=? WHERE id=? AND assignee_id=? AND owner_id=? AND profile_scope=?
        AND EXISTS(SELECT 1 FROM continuity_invitations WHERE id=? AND allow_tasks=1 AND ${validRecipient}) RETURNING id`)
        .bind(status,now,id,shareId,invite.owner_id,invite.profile_scope,shareId,...validArgs).first();
      if(!task)throw new WorkspaceError("This task is not assigned to you.");
      return task;
    }
    const tested=operation==="test";
    const column=tested?"tested_at":"last_accessed_at";
    const threshold=new Date(Date.now()-300000).toISOString();
    const write=await db.prepare(`UPDATE continuity_invitations SET ${column}=? WHERE id=? AND ${validRecipient}
      AND (${column} IS NULL${tested?"":" OR last_accessed_at<?"}) RETURNING id`)
      .bind(now,shareId,...validArgs,...(tested?[]:[threshold])).first();
    if(write)await recordEvent(shareId,tested?"tested":"opened").run();
    const tasks=invite.allow_tasks?(await db.prepare(`SELECT id,title,kind,status,
      CASE WHEN assignee_id=? THEN assignee_id ELSE NULL END AS assignee_id,updated_at FROM continuity_tasks
      WHERE owner_id=? AND profile_scope=? ORDER BY created_at,id LIMIT 100`).bind(shareId,invite.owner_id,invite.profile_scope).all()).results:[];
    return {id:shareId,recipient_name:invite.recipient_name,expires_at:invite.expires_at,owner_name:invite.owner_name,
      sections:JSON.parse(invite.sections),allow_tasks:!!invite.allow_tasks,tested_at:tested?invite.tested_at||now:invite.tested_at,tasks};
  }

  if(operation==="revoke"){
    const found=await db.prepare("SELECT id FROM continuity_invitations WHERE id=? AND owner_id=? AND profile_scope=? AND revoked_at IS NULL").bind(id,owner,scope).first();
    if(!found)throw new WorkspaceError("This invitation is unavailable.");
    await db.batch([
      db.prepare("UPDATE continuity_invitations SET revoked_at=?,token_hash=NULL WHERE id=? AND owner_id=?").bind(now,id,owner),
      db.prepare("UPDATE continuity_tasks SET assignee_id=NULL,updated_at=? WHERE owner_id=? AND assignee_id=?").bind(now,owner,id),
      recordEvent(id,"revoked"),
    ]);
    return {id};
  }

  if(!enabled)throw new WorkspaceError("A Family plan is required.");
  if(scope!=="owner"&&!await db.prepare("SELECT id FROM household_members WHERE id=? AND managed_by=? AND deleted_at IS NULL").bind(scope,owner).first()){
    throw new WorkspaceError("Choose one of your managed profiles.");
  }
  if(operation==="create"||operation==="publish"){
    const pack=await db.prepare("SELECT sections FROM family_packs WHERE owner_id=? AND profile_scope=? AND deleted_at IS NULL").bind(owner,scope).first();
    const sections=readableSections(pack?JSON.parse(pack.sections):{});
    const chosen=Array.isArray(args.sections)?args.sections:[];
    const selected=Object.fromEntries(Object.entries(sections).filter(([key])=>chosen.includes(key)));
    if(Object.keys(selected).length===0)throw new WorkspaceError("Save a pack and choose at least one section.");
    const allow=args.allowTasks===true?1:0;
    if(operation==="publish"){
      const result=await db.prepare("UPDATE continuity_invitations SET sections=?,allow_tasks=?,tested_at=NULL WHERE id=? AND owner_id=? AND profile_scope=? AND revoked_at IS NULL AND expires_at>? RETURNING id")
        .bind(JSON.stringify(selected),allow,id,owner,scope,now).first();
      if(!result)throw new WorkspaceError("This invitation is unavailable.");
      if(!allow)await db.prepare("UPDATE continuity_tasks SET assignee_id=NULL WHERE owner_id=? AND assignee_id=?").bind(owner,id).run();
      await recordEvent(id,"pack_updated").run();
      return {id};
    }
    const name=String(args.name??"").trim(),email=String(args.email??"").trim().toLowerCase(),expiry=new Date(String(args.expiry??""));
    if(!name||name.length>100||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||email===actor.email)throw new WorkspaceError("Enter your recipient’s name and a different email address.");
    if(!Number.isFinite(+expiry)||+expiry<=Date.now()||+expiry>Date.now()+366*86400000)throw new WorkspaceError("Choose an invitation expiry within one year.");
    const token=newToken(),shareId=crypto.randomUUID();
    const inserted=await db.prepare(`INSERT INTO continuity_invitations(id,owner_id,profile_scope,recipient_name,recipient_email,sections,allow_tasks,expires_at,token_hash)
      SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM continuity_invitations WHERE owner_id=? AND revoked_at IS NULL AND expires_at>?)<25 RETURNING id`)
      .bind(shareId,owner,scope,name,email,JSON.stringify(selected),allow,expiry.toISOString(),await digest(token),owner,now).first();
    if(!inserted)throw new WorkspaceError("You already have 25 open invitations.");
    await recordEvent(shareId,"created").run();
    return {id:shareId,token};
  }
  if(operation==="rotate"){
    const token=newToken();
    const updated=await db.prepare("UPDATE continuity_invitations SET token_hash=? WHERE id=? AND owner_id=? AND profile_scope=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>? RETURNING id")
      .bind(await digest(token),id,owner,scope,now).first();
    if(!updated)throw new WorkspaceError("Only pending invitations can receive a new link.");
    await recordEvent(id,"link_refreshed").run();
    return {id,token};
  }

  if(operation==="seed_tasks"||operation==="add_task"){
    const kind=String(args.kind);
    if(!taskKinds.has(kind))throw new WorkspaceError("Choose a checklist first.");
    if(operation==="seed_tasks"){
      await db.batch(checklistTemplates[kind as keyof typeof checklistTemplates].tasks.map((title,index)=>
        db.prepare("INSERT OR IGNORE INTO continuity_tasks(owner_id,profile_scope,kind,title,template_key) VALUES(?,?,?,?,?)")
          .bind(owner,scope,kind,title,index)));
      return {ok:true};
    }
    const title=String(args.title??"").trim();
    if(!title||title.length>240)throw new WorkspaceError("Enter a task of up to 240 characters.");
    return db.prepare("INSERT INTO continuity_tasks(owner_id,profile_scope,kind,title) VALUES(?,?,?,?) RETURNING id")
      .bind(owner,scope,kind,title).first();
  }
  if(operation==="remove_task"){
    await db.prepare("DELETE FROM continuity_tasks WHERE id=? AND owner_id=? AND profile_scope=?").bind(id,owner,scope).run();
    return {id};
  }
  if(operation==="update_task"){
    const status=args.status===undefined?null:String(args.status);
    const assigned=Object.hasOwn(args,"assignee");
    const assignee=args.assignee==null?null:String(args.assignee);
    if(status&&!statuses.has(status))throw new WorkspaceError("Choose a valid task status.");
    const row=await db.prepare(`UPDATE continuity_tasks SET status=COALESCE(?,status),assignee_id=CASE WHEN ? THEN ? ELSE assignee_id END,updated_at=?
      WHERE id=? AND owner_id=? AND profile_scope=? AND (? IS NULL OR EXISTS (
        SELECT 1 FROM continuity_invitations WHERE id=? AND owner_id=? AND profile_scope=? AND revoked_at IS NULL AND expires_at>? AND allow_tasks=1
      )) RETURNING id`).bind(status,assigned?1:0,assignee,now,id,owner,scope,assignee,assignee,owner,scope,now).first();
    if(!row)throw new WorkspaceError("Choose a current invitation or task.");
    return row;
  }
  throw new WorkspaceError("Choose a valid family action.");
}
