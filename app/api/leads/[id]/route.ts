import { NextRequest, NextResponse } from "next/server";
import { patchLead, patchInboundCall } from "@/lib/leads";
import { getAuthenticatedUser } from "@/lib/supabase-auth";
import { QueueStatus } from "@/types/lead";

export const dynamic = "force-dynamic";

const VALID_STATUSES: QueueStatus[] = ["new", "in_progress", "message_sent", "complete", "manual_follow_up"];

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      queue_status?: QueueStatus;
      notes?: string | null;
      table?: "inbound_calls" | "leads";
    };

    if (body.table === "inbound_calls") {
      const updated = await patchInboundCall(params.id, {
        notes: body.notes,
        crm_status: body.queue_status,
      });
      return NextResponse.json(updated);
    }

    if (body.queue_status && !VALID_STATUSES.includes(body.queue_status)) {
      return NextResponse.json({ error: "Invalid queue status." }, { status: 400 });
    }

    const updated = await patchLead(params.id, body);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/leads/[id] failed", error);
    return NextResponse.json({ error: "Failed to update lead." }, { status: 500 });
  }
}
