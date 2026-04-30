import { createClient } from "@supabase/supabase-js";
import { CallDirection, Lead, LeadGroups, QueueStatus } from "@/types/lead";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Missing Supabase env vars.");
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const QUEUE_STATUSES: QueueStatus[] = ["new", "in_progress", "message_sent", "complete", "manual_follow_up"];

function mapLead(row: Record<string, unknown>): Lead {
  const notes =
    (row.notes as string | null) ??
    (row.callback_notes as string | null) ??
    null;
  const metadata = (row.metadata as Record<string, unknown> | null) ?? null;
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ""),
    email: String(row.email ?? ""),
    phone: String(row.phone ?? ""),
    service_of_interest: (row.service_of_interest as string | null) ?? null,
    preferred_location: (row.preferred_location as string | null) ?? null,
    source_campaign: (row.source_campaign as string | null) ?? null,
    appointment_type:
      (row.appointment_type as string | null) ??
      (row.service_type as string | null) ??
      (row.service_of_interest as string | null) ??
      (metadata && (metadata.appointment as any)?.type) ??
      null,
    source: (row.source as string | null) ?? (row.source_campaign as string | null) ?? null,
    scheduled_at:
      (row.scheduled_at as string | null) ??
      (row.appointment_at as string | null) ??
      (row.callback_requested_at as string | null) ??
      (metadata && ((metadata.appointment as any)?.scheduled_at ?? (metadata.scheduled_at as string | null))) ??
      null,
    scheduled_time: (row.scheduled_time as string | null) ?? null,
    call_status: (row.call_status as string | null) ?? null,
    queue_status: String(row.queue_status) as QueueStatus,
    call_attempts: Number(row.call_attempts ?? 0),
    last_called_at: (row.last_called_at as string | null) ?? null,
    notes,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapInboundCall(row: Record<string, unknown>): Lead {
  const callerName = String(row.caller_name ?? "").trim();
  const callerNumber = String(row.caller_number ?? "").trim();
  const callId = String(row.call_id ?? row.id ?? "");
  const createdAt = String(row.started_at ?? row.created_at ?? new Date().toISOString());

  return {
    id: String(row.id),
    full_name: callerName || (callerNumber ? `Inbound ${callerNumber}` : `Inbound ${callId.slice(0, 8) || "Call"}`),
    email: "",
    phone: callerNumber,
    service_of_interest: (row.route as string | null) ?? "Inbound Call",
    preferred_location: (row.location as string | null) ?? null,
    source_campaign: "Inbound",
    appointment_type: (row.route as string | null) ?? "Inbound Call",
    source: "Inbound",
    scheduled_at: (row.started_at as string | null) ?? null,
    scheduled_time: null,
    call_status: String(row.crm_status ?? "") || null,
    queue_status: String(row.crm_status ?? "") as QueueStatus,
    call_attempts: 1,
    last_called_at: (row.ended_at as string | null) ?? (row.started_at as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    created_at: createdAt,
    updated_at: String(row.updated_at ?? createdAt),
  };
}

export async function fetchLeadGroups(direction: CallDirection = "outbound"): Promise<LeadGroups> {
  const supabase = getSupabase();

  const query = direction === "inbound"
    ? supabase
      .from("inbound_calls")
      .select("*")
      .order("created_at", { ascending: false })
    : supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false });

  const { data, error } = await query;

  if (error) throw new Error(`Supabase error: ${error.message}`);

  const grouped: LeadGroups = { new: [], in_progress: [], message_sent: [], complete: [], manual_follow_up: [] };
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const lead = direction === "inbound" ? mapInboundCall(row) : mapLead(row);
    if (QUEUE_STATUSES.includes(lead.queue_status)) {
      grouped[lead.queue_status].push(lead);
    }
  }
  return grouped;
}

export async function patchLead(
  id: string,
  payload: { queue_status?: QueueStatus; notes?: string | null },
): Promise<Lead> {
  const { data, error } = await getSupabase()
    .from("leads")
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new Error(`Supabase update error: ${error.message}`);
  return mapLead(data as Record<string, unknown>);
}

export async function patchInboundCall(
  id: string,
  payload: { notes?: string | null; crm_status?: QueueStatus },
): Promise<Lead> {
  const { data, error } = await getSupabase()
    .from("inbound_calls")
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new Error(`Supabase inbound update error: ${error.message}`);
  return mapInboundCall(data as Record<string, unknown>);
}

export async function updateLeadStatus(id: string, status: QueueStatus): Promise<Lead> {
  return patchLead(id, { queue_status: status });
}
