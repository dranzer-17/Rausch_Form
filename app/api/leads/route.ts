import { NextResponse } from "next/server";
import { fetchLeadGroups } from "@/lib/leads";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const grouped = await fetchLeadGroups();
    return NextResponse.json(grouped, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (error) {
    console.error("GET /api/leads failed", error);
    return NextResponse.json({ error: "Failed to fetch leads." }, { status: 500 });
  }
}
