"use client";

import { signOut } from "next-auth/react";
import { clientFor, type Command, type Result } from "./query";

async function send(payload: Command | { kind: "identity" }): Promise<Result> {
  try {
    const response=await fetch("/api/workspace",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
    const result=await response.json();
    return result;
  }catch{return {data:null,error:{code:"503",message:"The workspace could not be reached."}};}
}

export function createClient() {
  return {
    ...clientFor(send),
    auth: {
      async getUser() { const {data,error}=await send({kind:"identity"}); return {data:{user:data},error}; },
      async signOut(_options?: { scope: string }) { await signOut({redirect:false}); },
    },
  };
}
