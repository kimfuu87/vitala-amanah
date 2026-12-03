import { getCloudflareContext } from "@opennextjs/cloudflare";
import { auth } from "@/auth";

export type Scalar = string | number | null;
export type Row = Record<string, any>;
export type Actor = { id: string; email: string; user_metadata: { full_name?: string }; email_confirmed_at: string };
export interface Statement {
  bind(...values: Scalar[]): Statement;
  all(): Promise<{ results: Row[]; meta: { changes: number } }>;
  first(): Promise<Row | null>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}

export async function database() {
  const { env } = await getCloudflareContext({ async: true });
  const db = (env as unknown as { AMANAH_DB?: Database }).AMANAH_DB;
  if (!db) throw new Error("D1 workspace binding is missing");
  return db;
}

export async function sessionActor(): Promise<Actor | null> {
  if (!process.env.AUTH_SECRET) return null;
  const session = await auth();
  const user = session?.user;
  if (!session || !user?.id?.startsWith("google:") || !user.email) return null;
  return { id: user.id, email: user.email.trim().toLowerCase(), user_metadata: { full_name: user.name || undefined }, email_confirmed_at: session.expires };
}

export function ownerAdmin(actor: Actor | null) {
  return Boolean(actor?.email && actor.email === process.env.VITALA_OWNER_EMAIL?.trim().toLowerCase());
}
