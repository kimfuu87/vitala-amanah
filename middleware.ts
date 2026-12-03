import { auth } from "@/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function signInRedirect(request: NextRequest) {
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname === "/admin" ? "/admin" : "/app");
  return NextResponse.redirect(url);
}

const authenticated = auth(request => request.auth?.user?.id ? NextResponse.next() : signInRedirect(request));
export default function middleware(...args: Parameters<typeof authenticated>) {
  return process.env.AUTH_SECRET ? authenticated(...args) : signInRedirect(args[0]);
}

export const config = { matcher: ["/app/:path*", "/admin/:path*", "/onboarding/:path*"] };
