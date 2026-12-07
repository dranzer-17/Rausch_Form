import { buildBoard } from "@/lib/crm";
import { parsePageParams } from "@/lib/crm-cards";
import { jsonWithEtag } from "@/lib/etag-response";
import { getAuthenticatedUser } from "@/lib/auth";
import { parseLeadFilters } from "@/lib/lead-filters";

export const dynamic = "force-dynamic";

/** First page of every board column for the lead filters in the query string (lib/lead-filters.ts). */
export async function GET(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const page = parsePageParams(params, 25);
  if ("error" in page) return Response.json({ detail: page.error }, { status: 400 });
  try {
    return jsonWithEtag(request, await buildBoard(parseLeadFilters(params), page.limit));
  } catch (error) {
    console.error("GET /api/crm/board failed", error);
    return Response.json({ detail: "The board could not be loaded." }, { status: 500 });
  }
}
