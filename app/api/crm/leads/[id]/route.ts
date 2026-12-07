import { buildRealLeadDetail } from "@/lib/crm";
import { jsonWithEtag } from "@/lib/etag-response";
import { getAuthenticatedUser } from "@/lib/auth";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ detail: "Lead not found." }, { status: 404 });
  try {
    const detail = await buildRealLeadDetail(id);
    return detail ? jsonWithEtag(request, detail) : Response.json({ detail: "Lead not found." }, { status: 404 });
  } catch (error) {
    console.error("GET /api/crm/leads/[id] failed", error);
    return Response.json({ detail: "The lead could not be loaded." }, { status: 500 });
  }
}
