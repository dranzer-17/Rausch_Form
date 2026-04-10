import { NextRequest, NextResponse } from "next/server";
import { patchOutreach } from "@/lib/outreach";
import { getAuthenticatedUser } from "@/lib/supabase-auth";
import { OutreachQueueStatus } from "@/types/outreach";

export const dynamic = "force-dynamic";

const VALID_STATUSES: OutreachQueueStatus[] = ["new", "in_progress", "complete", "dismissed"];

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await request.json()) as { queue_status?: OutreachQueueStatus; raw_status?: string };

    if (!body.queue_status || !VALID_STATUSES.includes(body.queue_status)) {
      return NextResponse.json({ error: "Invalid queue status." }, { status: 400 });
    }

    const updated = await patchOutreach(params.id, body.queue_status, body.raw_status);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/outreach/[id] failed", error);
    return NextResponse.json({ error: "Failed to update outreach record." }, { status: 500 });
  }
}
