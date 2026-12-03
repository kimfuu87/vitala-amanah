import { redirect } from "next/navigation";
import { sessionActor } from "./runtime";

export async function requireAccount(destination: "/app" | "/admin") {
  if (!await sessionActor()) redirect(`/login?next=${encodeURIComponent(destination)}`);
}
