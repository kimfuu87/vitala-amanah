import { requestOrigin } from "@/lib/d1/origin";
import { createClient } from "@/lib/d1/server";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const operations = new Set([
  "owner", "create", "publish", "rotate", "revoke", "inbox", "accept", "open", "test",
  "seed_tasks", "add_task", "update_task", "remove_task",
]);

export async function POST(request: Request) {
  const db = await createClient();
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
  const { data: { user } } = await db.auth.getUser();
  if (!user) return json({ error: "Sign in to access your Family Pack." }, 401);
  const origin = request.headers.get("origin");
  const allowedOrigins = [requestOrigin(request), process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "")];
  if (origin && !allowedOrigins.includes(origin)) return json({ error: "Request origin is invalid." }, 403);

  const body = await request.json().catch(() => null);
  if (!body || !operations.has(body.operation) || typeof body.payload !== "object" || !body.payload || Array.isArray(body.payload)) {
    return json({ error: "Choose a valid family action." }, 400);
  }
  const { data, error } = await db.rpc("family_continuity", {
    operation: body.operation,
    args: body.payload,
  });
  if (error) {
    if (error.code === "P0001") return json({ error: error.message }, 400);
    if (error.code === "22P02" || error.code === "22007") return json({ error: "The invitation or task details are invalid." }, 400);
    console.error("[family-continuity]", error.code);
    return json({ error: "Family continuity is temporarily unavailable." }, 503);
  }
  return json(data);
}
