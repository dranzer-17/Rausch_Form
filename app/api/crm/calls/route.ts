import { buildCallPage } from "@/lib/crm";
import { parsePageParams } from "@/lib/crm-cards";
import { parseCallFilters } from "@/lib/call-filters";
import { jsonWithEtag } from "@/lib/etag-response";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** One page of calls (inbound + outbound), newest first. Query: call filters (lib/call-filters.ts), cursor, limit (1..100, default 30). */
export async function GET(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const page = parsePageParams(params, 30);
  if ("error" in page) return Response.json({ detail: page.error }, { status: 400 });
  try {
    return jsonWithEtag(request, await buildCallPage(parseCallFilters(params), page));
  } catch (error) {
    console.error("GET /api/crm/calls failed", error);
    return Response.json({ detail: "The calls could not be loaded." }, { status: 500 });
  }
}
