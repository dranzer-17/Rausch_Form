import { NextRequest, NextResponse } from "next/server";
import { fetchLeadGroups } from "@/lib/leads";
import { CallDirection } from "@/types/lead";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const directionParam = request.nextUrl.searchParams.get("direction");
    const direction: CallDirection = directionParam === "inbound" ? "inbound" : "outbound";

    const grouped = await fetchLeadGroups(direction);
    return NextResponse.json(grouped, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (error) {
    console.error("GET /api/leads failed", error);
    return NextResponse.json({ error: "Failed to fetch leads." }, { status: 500 });
  }
}
