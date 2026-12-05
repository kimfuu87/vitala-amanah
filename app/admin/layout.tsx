import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { ownerAdmin } from "@/lib/d1/owner";
import { database, sessionActor } from "@/lib/d1/runtime";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await sessionActor();
  if (!actor) redirect("/login?next=/admin");
  if (!(await ownerAdmin(await database(), actor))) notFound();
  return children;
}
