import { LEAD_STAGES, type LeadStage } from "@/components/dashboard/dashboard-data";
import { setCardStage } from "@/lib/crm";
import { getAuthenticatedUser } from "@/lib/auth";
import { STAGE_LABEL } from "@/lib/lead-filters";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const isLeadStage = (value: unknown): value is LeadStage => typeof value === "string" && (LEAD_STAGES as readonly string[]).includes(value);

/**
 * Moves the card that holds `id` (website lead id or any inbound call id of the caller) to a stage.
 * 200 -> the rebuilt LeadCard; 400 missing/unknown stage; 404 unknown id; 409 when the card cannot take that stage.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAuthenticatedUser())) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ detail: "Lead not found." }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  const stage = body && typeof body === "object" ? (body as { stage?: unknown }).stage : undefined;
  if (!isLeadStage(stage)) return Response.json({ detail: "Choose a valid stage." }, { status: 400 });
  try {
    const result = await setCardStage(id, stage);
    if (result.ok) return Response.json(result.card);
    if (result.reason === "not_allowed") return Response.json({ detail: `This caller cannot move to ${STAGE_LABEL[stage]}.` }, { status: 409 });
    return Response.json({ detail: "Lead not found." }, { status: 404 });
  } catch (error) {
    console.error("POST stage failed", error);
    return Response.json({ detail: "The lead status could not be updated." }, { status: 500 });
  }
}
