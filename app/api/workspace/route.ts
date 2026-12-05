import { googleSignInConfigured } from "@/lib/auth-availability";
import { requestOrigin } from "@/lib/d1/origin";
import { execute } from "@/lib/d1/commands";
import { sessionActor } from "@/lib/d1/runtime";

export async function POST(request:Request){
  const headers={"Cache-Control":"private, no-store"};
  const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
  const denied=(code:string,message:string)=>({data:null,error:{code,message}});
  if(request.headers.get("origin")!==requestOrigin(request) || !request.headers.get("content-type")?.startsWith("application/json"))
    return json(denied("403","Request origin is invalid."),403);
  const text=await request.text();
  if(text.length>64000)return json(denied("413","This request is too large."),413);
  let command;
  try{command=JSON.parse(text);}catch{return json(denied("400","Invalid request."),400);}
  if(!command||!["identity","table","rpc"].includes(command.kind))return json(denied("400","Invalid request."),400);
  if(command.kind==="rpc"&&(typeof command.operation!=="string"||!command.payload||typeof command.payload!=="object"||Array.isArray(command.payload)))
    return json(denied("400","Invalid action."),400);
  const publicRead=command.kind==="rpc"&&command.operation==="founding_pro_availability";
  if(publicRead&&!googleSignInConfigured())
    return json(denied("503","Claims open when Google sign-in is configured."),503);
  const actor=publicRead?null:await sessionActor();
  if(command.kind==="identity")return json({data:actor,error:null});
  if(!actor&&!publicRead)return json(denied("401","Sign in to access your workspace."),401);
  const result=await execute(command,actor);
  return json(result,result.error?.code==="503"?503:200);
}
