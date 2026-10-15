import { buildRealSnapshot } from "@/lib/crm";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  try {
    return Response.json(await buildRealSnapshot(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/crm/snapshot failed", error);
    return Response.json({ detail: "The dashboard data could not be loaded." }, { status: 500 });
  }
}
