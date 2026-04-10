import { createClient } from "@supabase/supabase-js";
import { OutreachGroups, OutreachQueueStatus, OutreachRecord } from "@/types/outreach";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Missing Supabase env vars.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

const STATUS_TO_QUEUE: Record<string, OutreachQueueStatus> = {
  pending: "new",
  called_waiting: "new",
  callback_scheduled: "in_progress",
  booking_link_sent: "complete",
  transferred_human: "complete",
  declined: "dismissed",
  no_answer: "dismissed",
};

// dismissed is read-only from DB — never patched via API
const QUEUE_TO_STATUS: Partial<Record<OutreachQueueStatus, string>> = {
  new: "pending",
  in_progress: "callback_scheduled",
  complete: "booking_link_sent",
};

function mapOutreach(row: Record<string, unknown>): OutreachRecord {
  const status = String(row.status ?? "");
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    email_address: String(row.email_address ?? ""),
    phone_number: String(row.phone_number ?? ""),
    status,
    appointment_date: (row.appointment_date as string | null) ?? null,
    call_attempts: Number(row.call_attempts ?? 0),
    scheduled_call_at: (row.scheduled_call_at as string | null) ?? null,
    created_at: row.created_at && !isNaN(new Date(String(row.created_at)).getTime()) ? String(row.created_at) : new Date().toISOString(),
    queue_status: STATUS_TO_QUEUE[status] ?? "new",
  };
}

export async function fetchOutreachGroups(): Promise<OutreachGroups> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("outreach")
    .select(
      "id,name,email_address,phone_number,status,appointment_date,call_attempts,scheduled_call_at,created_at",
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Supabase error: ${error.message}`);

  const grouped: OutreachGroups = { new: [], in_progress: [], complete: [], dismissed: [] };
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const record = mapOutreach(row);
    grouped[record.queue_status].push(record);
  }
  return grouped;
}

export async function patchOutreach(
  id: string,
  queueStatus: OutreachQueueStatus,
  rawStatus?: string,
): Promise<OutreachRecord> {
  const newStatus = rawStatus ?? QUEUE_TO_STATUS[queueStatus];
  const { data, error } = await getSupabase()
    .from("outreach")
    .update({ status: newStatus })
    .eq("id", id)
    .select(
      "id,name,email_address,phone_number,status,appointment_date,call_attempts,scheduled_call_at,created_at",
    )
    .single();

  if (error) throw new Error(`Supabase update error: ${error.message}`);
  return mapOutreach(data as Record<string, unknown>);
}
