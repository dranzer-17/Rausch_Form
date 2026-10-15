import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { ActivityEntry, Lead, LeadDetail, LeadStage, Metrics } from "@/components/dashboard/dashboard-data";

// Builds the dashboard's data (Snapshot / LeadDetail) from the live Rausch Supabase tables:
// leads, inbound_calls, appointments, call_logs, sms_conversations.

type Row = Record<string, unknown>;
const TZ = "America/Los_Angeles";
export const LOCATIONS = ["Laguna Niguel", "Dana Point", "Mission Viejo", "Fort Fitness - Laguna Hills"];

function db(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Missing Supabase env vars.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type Query = { eq?: [string, string]; order?: [string, boolean] };

async function rows(table: string, opts: Query = {}): Promise<Row[]> {
  let query = db().from(table).select("*");
  if (opts.eq) query = query.eq(opts.eq[0], opts.eq[1]);
  if (opts.order) query = query.order(opts.order[0], { ascending: opts.order[1] });
  const { data, error } = await query;
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as Row[];
}

const str = (v: unknown) => (v == null ? "" : String(v));
const shortId = (id: string) => id.replace(/-/g, "").slice(0, 6).toUpperCase();

/** queue_status (+ lead_outcome) → dashboard stage */
export function stageFor(queueStatus: string, outcome?: string | null): LeadStage {
  if (queueStatus === "new") return "new";
  if (queueStatus === "message_sent" || queueStatus === "in_progress") return "cadence";
  if (queueStatus === "manual_follow_up") return "attention";
  if (queueStatus === "complete") return outcome === "booked" ? "booked" : "closed";
  return "attention";
}

/** dashboard stage → fields to write on leads */
export function leadPatchForStage(stage: LeadStage): Row {
  const now = new Date().toISOString();
  switch (stage) {
    case "new": return { queue_status: "new", lead_outcome: null, call_attempts: 0, sms_sent_at: null, updated_at: now };
    case "cadence": return { queue_status: "message_sent", updated_at: now };
    case "attention": return { queue_status: "manual_follow_up", lead_outcome: "manual", updated_at: now };
    case "booked": return { queue_status: "complete", lead_outcome: "booked", updated_at: now };
    case "closed": return { queue_status: "complete", lead_outcome: "not_interested", updated_at: now };
  }
}

export function inboundPatchForStage(stage: LeadStage): Row {
  return { crm_status: stage === "booked" || stage === "closed" ? "complete" : "manual_follow_up", updated_at: new Date().toISOString() };
}

function nextStep(stage: LeadStage, row: Row): string {
  if (stage === "new") return "Intro text, then scheduling call";
  if (stage === "cadence") return Number(row.call_attempts ?? 0) > 0 ? "Follow-up call" : "Scheduling call";
  if (stage === "attention") return row.callback_requested_at ? "Call back at requested time" : "Staff follow-up";
  if (stage === "booked") return "Appointment confirmed";
  return "Outreach complete";
}

function leadFromRow(row: Row): Lead {
  const stage = stageFor(str(row.queue_status), (row.lead_outcome as string | null) ?? null);
  const id = str(row.id);
  const reviewReason = stage === "attention" ? (str(row.callback_notes) || str(row.notes) || "Needs staff follow-up") : null;
  return {
    id,
    display_id: `RPT-${shortId(id)}`,
    full_name: str(row.full_name) || "Unknown",
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    source: str(row.source_campaign) || "website_form",
    status: str(row.queue_status),
    stage,
    cadence_state: stage === "booked" || stage === "closed" ? "completed" : "active",
    needs_review: stage === "attention",
    review_reason: reviewReason,
    next_event_id: null,
    next_step: nextStep(stage, row),
    next_channel: stage === "new" ? "sms" : stage === "cadence" ? "call" : null,
    next_scheduled_for: (row.callback_requested_at as string | null) ?? null,
    created_at: str(row.created_at),
    last_contacted_at: (row.last_called_at as string | null) ?? (row.sms_sent_at as string | null) ?? null,
    location: (row.preferred_location as string | null) ?? undefined,
    cadence_progress: Number(row.call_attempts ?? 0),
    cadence_total: 3,
    cadence_version_name: "Rausch outreach",
    owner: "Unassigned",
    lead_type: ((row.service_of_interest as string | null) ?? undefined) as Lead["lead_type"],
    is_test: false,
    number_block: null,
  };
}

function leadFromInbound(row: Row): Lead {
  const id = str(row.id);
  const stage: LeadStage = str(row.crm_status) === "complete" ? (row.appointment_id ? "booked" : "closed") : "attention";
  const number = str(row.caller_number);
  return {
    id,
    display_id: `IN-${shortId(id)}`,
    full_name: str(row.caller_name) || (number ? `Inbound ${number}` : "Inbound caller"),
    phone: number || null,
    email: null,
    source: "inbound_call",
    status: str(row.crm_status),
    stage,
    cadence_state: "completed",
    needs_review: stage === "attention",
    review_reason: stage === "attention" ? str(row.notes) || "Inbound call needs follow-up" : null,
    next_event_id: null,
    next_step: stage === "attention" ? "Staff follow-up" : stage === "booked" ? "Appointment confirmed" : "Call handled",
    next_channel: null,
    next_scheduled_for: null,
    created_at: str(row.started_at ?? row.created_at),
    last_contacted_at: (row.ended_at as string | null) ?? (row.started_at as string | null) ?? null,
    location: (row.location as string | null) ?? undefined,
    cadence_progress: 0,
    cadence_total: 0,
    owner: "Unassigned",
    lead_type: ((row.route as string | null) ?? "General inquiry") as Lead["lead_type"],
    is_test: false,
    number_block: null,
  };
}

/** appointment_date + appointment_time (LA wall clock) → UTC ISO */
function laToUtc(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time || "09:00").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLa = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess - (asLa - guess)).toISOString();
}

const PRACTITIONER_FOR_LOCATION: Record<string, string> = {
  "Laguna Niguel": "laguna-niguel", "Dana Point": "dana-point", "Mission Viejo": "mission-viejo", "Fort Fitness - Laguna Hills": "fort-fitness",
};

function appointmentFromRow(row: Row): Row {
  const location = str(row.location) || "Laguna Niguel";
  return {
    id: str(row.id), lead_id: str(row.lead_id), full_name: str(row.patient_name) || "Patient",
    start_utc: laToUtc(str(row.appointment_date), str(row.appointment_time).slice(0, 5)),
    location, practitioner_id: PRACTITIONER_FOR_LOCATION[location] ?? "laguna-niguel",
    duration_minutes: 30, case_title: str(row.service) || "Evaluation", state: str(row.status) || "scheduled",
    type: str(row.service) || "Evaluation",
  };
}

function metricsFor(leads: Lead[], calls: Row[], messages: Row[], appointments: Row[]): Metrics {
  const outbound = messages.filter((m) => str(m.direction) === "outbound" || str(m.role) === "assistant");
  const completed = calls.filter((c) => /complete|ended|answered|booked/i.test(str(c.call_status) + str(c.outcome)));
  const seconds = calls.reduce((n, c) => n + Number(c.duration_seconds ?? 0), 0);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  return {
    total_leads: leads.length, messages_sent: outbound.length, messages_delivered: outbound.length, messages_failed: 0,
    messages_pending: 0, messages_delivery_rate: pct(outbound.length, outbound.length),
    calls_completed: completed.length, calls_completion_rate: pct(completed.length, calls.length),
    calls_reached_rate: pct(completed.length, calls.length), voice_minutes: Math.round(seconds / 60), voice_seconds: seconds,
    voice_cost: 0, calls_logged: calls.length, booked_appointments: appointments.filter((a) => str(a.status) !== "cancelled").length,
    staff_handoffs: leads.filter((l) => l.stage === "attention").length,
    review_rate: pct(leads.filter((l) => l.needs_review).length, leads.length),
    booked_rate: pct(leads.filter((l) => l.stage === "booked").length, leads.length),
  };
}

export async function buildRealSnapshot() {
  const [leadRows, inboundRows, apptRows, callRows, smsRows] = await Promise.all([
    rows("leads", { order: ["created_at", false] }),
    rows("inbound_calls", { order: ["created_at", false] }),
    rows("appointments", { order: ["appointment_date", true] }),
    rows("call_logs"),
    rows("sms_conversations"),
  ]);
  const leads = [...leadRows.map(leadFromRow), ...inboundRows.map(leadFromInbound)];
  const counts: Record<LeadStage, number> = { new: 0, cadence: 0, attention: 0, booked: 0, closed: 0 };
  for (const lead of leads) counts[lead.stage]++;
  const appointments = apptRows.filter((a) => str(a.status) !== "cancelled").map(appointmentFromRow);
  const byLocation = Object.fromEntries(LOCATIONS.map((loc) => {
    const ls = leads.filter((l) => l.location === loc);
    const ids = new Set(ls.map((l) => l.id));
    return [loc, metricsFor(ls, callRows.filter((c) => ids.has(str(c.lead_id))), smsRows.filter((m) => ids.has(str(m.lead_id))), apptRows.filter((a) => str(a.location) === loc))];
  }));
  return {
    counts, leads, appointments,
    metrics: metricsFor(leads, callRows, smsRows, apptRows),
    metrics_by_location: byLocation,
    system: { provider_queue: 0, handoff_queue: counts.attention, unknown_events: 0, review_queue: counts.attention },
    generated_at: new Date().toISOString(),
  };
}

export async function buildRealLeadDetail(id: string): Promise<LeadDetail | null> {
  const [leadRows, inboundRows] = await Promise.all([
    rows("leads", { eq: ["id", id] }),
    rows("inbound_calls", { eq: ["id", id] }),
  ]);
  const leadRow = leadRows[0];
  const inboundRow = inboundRows[0];
  if (!leadRow && !inboundRow) return null;
  const lead = leadRow ? leadFromRow(leadRow) : leadFromInbound(inboundRow);

  const [callRows, smsRows, apptRows] = leadRow
    ? await Promise.all([
        rows("call_logs", { eq: ["lead_id", id] }),
        rows("sms_conversations", { eq: ["lead_id", id] }),
        rows("appointments", { eq: ["lead_id", id] }),
      ])
    : [[], [], []];

  const calls = (inboundRow ? [{ id: inboundRow.id, called_at: inboundRow.started_at, duration_seconds: inboundRow.duration_seconds, call_status: "inbound", outcome: inboundRow.crm_status, notes: inboundRow.notes }] : callRows)
    .sort((a, b) => str(a.called_at ?? a.created_at).localeCompare(str(b.called_at ?? b.created_at)))
    .map((c) => ({
      id: str(c.id), dialed_at: c.called_at ?? c.created_at, duration_seconds: Number(c.duration_seconds ?? 0),
      answer_state: str(c.call_status) || "completed", ended_reason: str(c.outcome) || str(c.call_status),
      summary_text: str(c.notes) || "No summary recorded for this call.", transcript_text: str(c.notes) || "Transcript not stored for this call.",
    }));
  const messages = smsRows
    .sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)))
    .map((m) => {
      const inbound = str(m.direction) === "inbound" || str(m.role) === "user";
      return { id: str(m.id), direction: inbound ? "inbound" : "outbound", occurred_at: m.created_at, body: str(m.message), delivery_status: inbound ? "received" : "delivered" };
    });
  const appointments = apptRows.map(appointmentFromRow);

  const activity: ActivityEntry[] = [
    { id: `${id}-created`, action: "lead.created", occurred_at: lead.created_at, actor_type: "automation" as const, actor_name: "Website form", category: "employee" as const, title: lead.source === "inbound_call" ? "Inbound call received" : "Lead submitted", details: { location: lead.location, service: lead.lead_type } },
    ...messages.map((m) => ({ id: `${m.id}-a`, action: "message", occurred_at: str(m.occurred_at), actor_type: "automation" as const, actor_name: "Rausch SMS", category: "messages" as const, title: m.direction === "inbound" ? "Text received" : "Text sent", details: {} })),
    ...calls.map((c) => ({ id: `${c.id}-a`, action: "call", occurred_at: str(c.dialed_at), actor_type: "automation" as const, actor_name: "Elliot (voice agent)", category: "calls" as const, title: "Call completed", details: { outcome: c.ended_reason } })),
    ...appointments.map((a) => ({ id: `${a.id}-a`, action: "appointment.created", occurred_at: str(a.start_utc), actor_type: "automation" as const, actor_name: "Elliot (voice agent)", category: "appointments" as const, title: "Appointment booked", details: { location: a.location } })),
  ].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  return {
    lead: { ...lead, timezone: TZ, do_not_contact: false, notes: leadRow?.notes ?? inboundRow?.notes ?? null },
    events: [], messages, calls, appointments, history: [], activity, cadence_actions: [], cadence_version: null,
  };
}

export async function setLeadStage(id: string, stage: LeadStage) {
  const supabase = db();
  const { data } = await supabase.from("leads").update(leadPatchForStage(stage)).eq("id", id).select("id");
  if (data && data.length) return true;
  const inbound = await supabase.from("inbound_calls").update(inboundPatchForStage(stage)).eq("id", id).select("id");
  if (inbound.error) throw new Error(inbound.error.message);
  return Boolean(inbound.data?.length);
}

export async function createLeadFromDashboard(body: Row) {
  const fullName = `${str(body.first_name).trim()} ${str(body.last_name).trim()}`.trim();
  const phone = str(body.phone).trim();
  if (!fullName || !/^\+\d{11,15}$/.test(phone)) throw new Error("Enter a full name and a valid phone number.");
  const location = LOCATIONS.includes(str(body.location)) ? str(body.location) : "Laguna Niguel";
  const { data, error } = await db().from("leads").insert({
    full_name: fullName, phone, email: body.email ? str(body.email).trim().toLowerCase() : null,
    service_of_interest: str(body.lead_type) || "Physical Therapy", preferred_location: location,
    source_campaign: body.referred_by ? `Dashboard · ${str(body.referred_by)}` : "Dashboard",
    queue_status: "new", call_attempts: 0,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return leadFromRow(data as Row);
}
