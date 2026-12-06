import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

// Next 16 name for middleware.ts. First gate for the dashboard and its APIs: no valid
// session JWT -> login page (pages) or 401 (APIs). Pages/routes also re-check the user
// against staff_users (lib/auth.ts), so a deactivated account is cut off at once.

export async function proxy(request: NextRequest) {
  if (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ detail: "Please sign in again." }, { status: 401 });
  }
  const login = new URL("/auth/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/crm-dashboard", "/crm-dashboard/:path*", "/api/crm/:path*"],
};
