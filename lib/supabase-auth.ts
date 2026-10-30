import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export async function getAuthSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY for auth client.",
    );
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set() {
        // Server Components cannot write cookies directly.
      },
      remove() {
        // Server Components cannot write cookies directly.
      },
    },
  });
}

// getClaims() verifies the session JWT locally against the project's cached
// ES256 public key, so pages and APIs keep working when Supabase Auth is slow
// or down. getUser() would call the Auth server on every request.
export async function getAuthenticatedUser() {
  const supabase = await getAuthSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    return null;
  }

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown>,
  };
}