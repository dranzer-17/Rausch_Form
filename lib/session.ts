import { SignJWT, jwtVerify } from "jose";

// Staff session = HS256 JWT (secret AUTH_SECRET) in an httpOnly cookie. No Next/server-only
// imports here so proxy.ts can use it too.

export const SESSION_COOKIE = "rausch_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const ISSUER = "rausch-dashboard";

export type SessionClaims = { sub: string; email: string; name: string };

let cachedKey: Uint8Array | null = null;
function secretKey(): Uint8Array {
  if (cachedKey) return cachedKey;
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters.");
  cachedKey = new TextEncoder().encode(secret);
  return cachedKey;
}

export async function createSessionToken(claims: SessionClaims): Promise<string> {
  return new SignJWT({ email: claims.email, name: claims.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Claims of a valid, unexpired token; null for anything else (never throws on bad input). */
export async function verifySessionToken(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], issuer: ISSUER });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    return { sub: payload.sub, email: String(payload.email ?? ""), name: String(payload.name ?? "") };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAge: number) {
  return { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge };
}
