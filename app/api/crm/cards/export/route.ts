import { buildCardsCsv } from "@/lib/crm";
import { getAuthenticatedUser } from "@/lib/auth";
import { clinicDayOf, parseLeadFilters } from "@/lib/lead-filters";

export const dynamic = "force-dynamic";

/** The filtered lead list as CSV (columns: Lead, Status, Source, Calls, Owner, Location, Last activity). */
export async function GET(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  try {
    const csv = await buildCardsCsv(parseLeadFilters(new URL(request.url).searchParams));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rausch-leads-${clinicDayOf(new Date())}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/crm/cards/export failed", error);
    return Response.json({ detail: "The export could not be created." }, { status: 500 });
  }
}
