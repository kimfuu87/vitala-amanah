import { requestOrigin } from "@/lib/d1/origin";
import { createClient } from "@/lib/d1/server";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
  const origin = request.headers.get("origin");
  if (origin && origin !== requestOrigin(request) && origin !== process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "")) {
    return json({ error: "Request origin is invalid." }, 403);
  }
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at || user.email === "demo@vitala-amanah.app" || user.email === process.env.DEMO_ACCOUNT_EMAIL) {
    return json({ error: "Sign in with a verified private account to request setup." }, 401);
  }
  const { error } = await db.from("account_requests").insert({ owner_id: user.id, request_type: "assisted_setup" });
  if (error?.code === "23505") return json({ message: "Your setup request is already pending." });
  if (error) return json({ error: "The request could not be saved. Please try again." }, 503);
  return json({ message: "Setup requested. The team will contact you at your account email to arrange a session." });
}
