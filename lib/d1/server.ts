import { clientFor } from "./query";
import { execute } from "./commands";
import { sessionActor } from "./runtime";

export async function createClient() {
  const actor=await sessionActor();
  return {...clientFor(command=>execute(command,actor,true)),auth:{async getUser(){return {data:{user:actor}};}}};
}

export function createAdminClient() {
  return clientFor(command=>execute(command,null,true));
}
