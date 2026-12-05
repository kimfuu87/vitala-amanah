import { googleSignInConfigured } from "@/lib/auth-availability";

export function GET() {
  return Response.json({ google: googleSignInConfigured() },
    {headers:{"Cache-Control":"no-store"}});
}
