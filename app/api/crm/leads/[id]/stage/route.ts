import type { LeadStage } from "@/components/dashboard/dashboard-data";
import { buildRealLeadDetail, setLeadStage } from "@/lib/crm";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";
const STAGES: LeadStage[] = ["new", "cadence", "attention", "booked", "closed"];

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { stage?: LeadStage };
  const stage = body.stage ?? "cadence";
  if (!STAGES.includes(stage)) return Response.json({ detail: "Choose a valid stage." }, { status: 400 });
  try {
    if (!(await setLeadStage(id, stage))) return Response.json({ detail: "Lead not found." }, { status: 404 });
    return Response.json((await buildRealLeadDetail(id))?.lead ?? { id, stage });
  } catch (error) {
    console.error("POST stage failed", error);
    return Response.json({ detail: "The lead status could not be updated." }, { status: 500 });
  }
}
