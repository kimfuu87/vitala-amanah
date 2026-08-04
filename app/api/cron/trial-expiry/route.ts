import { NextRequest,NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime="nodejs";
export async function GET(request:NextRequest){
  const expected=process.env.CRON_SECRET,provided=request.headers.get("authorization");
  if(!expected||provided!==`Bearer ${expected}`)return NextResponse.json({error:"Unauthorized"},{status:401});
  try{const db=createAdminClient();const [founding,billing,adminGrants]=await Promise.all([db.rpc("process_founding_trial_expiry"),db.rpc("process_billing_grace_expiry"),db.rpc("process_admin_grant_expiry")]);if(founding.error)throw founding.error;if(billing.error)throw billing.error;if(adminGrants.error)throw adminGrants.error;return NextResponse.json({founding:founding.data,billing:billing.data,admin_grants:adminGrants.data})}
  catch(error){console.error("[trial-expiry] scheduled processing failed",error);return NextResponse.json({error:"Trial processing failed"},{status:500})}
}
