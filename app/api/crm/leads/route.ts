import { createLeadFromDashboard } from "@/lib/crm";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  try {
    const lead = await createLeadFromDashboard(await request.json());
    return Response.json(lead, { status: 201 });
  } catch (error) {
    return Response.json({ detail: error instanceof Error ? error.message : "The lead could not be created." }, { status: 400 });
  }
}
