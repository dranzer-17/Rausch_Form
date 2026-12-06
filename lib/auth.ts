import "server-only";
import { cookies } from "next/headers";
import { getActiveStaffUser } from "@/lib/db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/**
 * The signed-in staff user, or null. Verifies the session JWT, then checks the account is
 * still active, so removing or deactivating a staff_users row signs that person out at once.
 */
export async function getAuthenticatedUser() {
  const claims = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const user = await getActiveStaffUser(claims.sub);
  if (!user) return null;
  return { id: user.id, email: user.email, user_metadata: { full_name: user.full_name ?? undefined } as Record<string, unknown> };
}
