import { availability, claimTrial, applyStripe, expireAccess, trialStatus } from "./billing";
import { adminCommand } from "./admin-operations";
import { runContinuity } from "./continuity";
import { database, type Actor } from "./runtime";
import { lifetimeOwnerPlan, ownerAdmin } from "./owner";
import { queryWorkspace, WorkspaceError } from "./store";
import type { Command, Result } from "./query";

export async function execute(command: Command, actor: Actor | null, internal = false): Promise<Result> {
  try {
    const db=await database();
    if(command.kind==="rpc"&&command.operation==="founding_pro_availability")return {data:await availability(db),error:null};
    if(internal&&command.kind==="rpc"&&command.operation==="apply_vitala_stripe_event")return {data:await applyStripe(db,command.payload),error:null};
    if(internal&&command.kind==="rpc"&&command.operation==="process_workspace_expiry")return {data:await expireAccess(db),error:null};
    if(!actor)throw new WorkspaceError("Sign in to access your workspace.","401");
    if(command.kind==="table"){
      if(command.table==="admin_roles"){
        if(command.action!=="select")throw new WorkspaceError("Invalid owner role operation.");
        return {data:await ownerAdmin(db,actor)?{role:"owner",lifetime_plan:await lifetimeOwnerPlan(db,actor.id)}:null,error:null};
      }
      return {data:await queryWorkspace(db,actor,command,internal),error:null};
    }
    const args=command.payload;
    let data;
    if(command.operation==="founding_trial_status")data=await trialStatus(db,actor);
    else if(command.operation==="claim_founding_pro_trial")data=await claimTrial(db,actor);
    else if(command.operation==="family_continuity"&&internal)data=await runContinuity(db,actor,String(args.operation),args.args as Record<string,unknown>);
    else if(command.operation.startsWith("admin_"))data=await adminCommand(db,actor,command.operation,args);
    else if(command.operation==="create_family_household"){
      const name=String(args.household_name??"").trim();
      if(!name||name.length>100)throw new WorkspaceError("Enter a household name of up to 100 characters.");
      const profile=await db.prepare("SELECT plan,full_name,household_id FROM profiles WHERE id=?").bind(actor.id).first();
      if(profile?.household_id)data=profile.household_id;
      else{
        if(!profile||profile.plan==="free")throw new WorkspaceError("A paid plan is required for managed family profiles.");
        const next=crypto.randomUUID();
        await db.batch([
          db.prepare("INSERT OR IGNORE INTO households(id,name,created_by) VALUES(?,?,?)").bind(next,name,actor.id),
          db.prepare("INSERT INTO household_members(household_id,managed_by,user_id,display_name,relationship,member_type,role,can_view_household_assets) SELECT id,?,?,?,'Self','adult','owner',1 FROM households WHERE id=?").bind(actor.id,actor.id,profile.full_name??"Household owner",next),
          db.prepare("UPDATE profiles SET household_id=(SELECT id FROM households WHERE created_by=?),account_type='family' WHERE id=?").bind(actor.id,actor.id),
        ]);
        data=(await db.prepare("SELECT household_id FROM profiles WHERE id=?").bind(actor.id).first())?.household_id;
      }
    }else throw new WorkspaceError("Choose a valid workspace action.");
    return {data,error:null};
  } catch(error) {
    if(error instanceof WorkspaceError)return {data:null,error:{code:error.code,message:error.message}};
    const message=String(error);
    if(message.includes("UNIQUE constraint failed"))return {data:null,error:{code:"23505",message:"This record already exists."}};
    if(message.includes("Free plan allows")||message.includes("managed profile limit")) {
      return {data:null,error:{code:"P0001",message:"You’ve reached the record limit for your current plan."}};
    }
    return {data:null,error:{code:"503",message:"The workspace could not complete this request."}};
  }
}
