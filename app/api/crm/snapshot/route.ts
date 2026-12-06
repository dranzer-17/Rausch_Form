import { buildRealSnapshot } from "@/lib/crm";
import { jsonWithEtag } from "@/lib/etag-response";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  try {
    return jsonWithEtag(request, await buildRealSnapshot());
  } catch (error) {
    console.error("GET /api/crm/snapshot failed", error);
    return Response.json({ detail: "The dashboard data could not be loaded." }, { status: 500 });
  }
}
