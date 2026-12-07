import { buildCardPage } from "@/lib/crm";
import { parsePageParams } from "@/lib/crm-cards";
import { jsonWithEtag } from "@/lib/etag-response";
import { getAuthenticatedUser } from "@/lib/auth";
import { parseLeadFilters, parseStages } from "@/lib/lead-filters";

export const dynamic = "force-dynamic";

/**
 * One page of lead cards (the list, or one board column with `stage`), newest activity first.
 * Query: lead filters (lib/lead-filters.ts), stage, cursor, limit (1..100, default 25).
 */
export async function GET(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const page = parsePageParams(params, 25);
  if ("error" in page) return Response.json({ detail: page.error }, { status: 400 });
  const [stage = null] = parseStages(params.get("stage"));
  try {
    return jsonWithEtag(request, await buildCardPage(parseLeadFilters(params), { stage, ...page }));
  } catch (error) {
    console.error("GET /api/crm/cards failed", error);
    return Response.json({ detail: "The leads could not be loaded." }, { status: 500 });
  }
}
