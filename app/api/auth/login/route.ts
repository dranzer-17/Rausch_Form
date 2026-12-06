import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { findStaffUserByEmail } from "@/lib/db";
import { clearLoginFailures, loginBlockedFor, recordLoginFailure } from "@/lib/login-rate-limit";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from "@/lib/session";

export const dynamic = "force-dynamic";

const INVALID = "Invalid email or password.";

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
let dummyHash: string | null = null;
function getDummyHash() {
  dummyHash ??= bcrypt.hashSync(randomBytes(16).toString("hex"), 10);
  return dummyHash;
}

function clientIp(request: Request): string {
  // Caddy sets X-Forwarded-For to the real client address.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 320 || password.length > 200) {
    return NextResponse.json({ error: INVALID }, { status: 400 });
  }

  const ip = clientIp(request);
  const wait = loginBlockedFor(ip, email);
  if (wait) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Please wait ${Math.ceil(wait / 60)} minute(s) and try again.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }

  let user;
  try {
    user = await findStaffUserByEmail(email);
  } catch (error) {
    console.error("login: staff lookup failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Sign-in is unavailable right now. Please try again shortly." }, { status: 503 });
  }

  const ok = await bcrypt.compare(password, user?.password_hash || getDummyHash());
  if (!user || !user.active || !ok) {
    recordLoginFailure(ip, email);
    return NextResponse.json({ error: INVALID }, { status: 401 });
  }

  clearLoginFailures(ip, email);
  const token = await createSessionToken({ sub: user.id, email: user.email, name: user.full_name ?? "" });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(SESSION_TTL_SECONDS));
  return response;
}
