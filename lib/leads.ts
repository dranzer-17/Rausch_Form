import { createClient } from "@supabase/supabase-js";
import { Lead, LeadGroups, QueueStatus } from "@/types/lead";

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

const QUEUE_STATUSES: QueueStatus[] = ["new", "in_progress", "complete", "manual_follow_up"];

function mapLead(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ""),
    email: String(row.email ?? ""),
    phone: String(row.phone ?? ""),
    service_of_interest: (row.service_of_interest as string | null) ?? null,
    preferred_location: (row.preferred_location as string | null) ?? null,
    source_campaign: (row.source_campaign as string | null) ?? null,
    queue_status: String(row.queue_status) as QueueStatus,
    call_attempts: Number(row.call_attempts ?? 0),
    last_called_at: (row.last_called_at as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function fetchLeadGroups(): Promise<LeadGroups> {
  const { data, error } = await getSupabase()
    .from("leads")
    .select(
      "id,full_name,email,phone,service_of_interest,preferred_location,source_campaign,queue_status,call_attempts,last_called_at,notes,created_at,updated_at",
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Supabase error: ${error.message}`);

  const grouped: LeadGroups = { new: [], in_progress: [], complete: [], manual_follow_up: [] };
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const lead = mapLead(row);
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
    .select(
      "id,full_name,email,phone,service_of_interest,preferred_location,source_campaign,queue_status,call_attempts,last_called_at,notes,created_at,updated_at",
    )
    .single();

  if (error) throw new Error(`Supabase update error: ${error.message}`);
  return mapLead(data as Record<string, unknown>);
}

export async function updateLeadStatus(id: string, status: QueueStatus): Promise<Lead> {
  return patchLead(id, { queue_status: status });
}
