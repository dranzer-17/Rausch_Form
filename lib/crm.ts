import "server-only";
import type { ActivityEntry, Lead, LeadDetail, LeadStage, Metrics } from "@/components/dashboard/dashboard-data";
import {
  getInboundCall, getLead, insertLead, loadLeadActivity, loadSnapshotRows, updateInboundCall, updateLead,
  type AppointmentRow, type CallLogRow, type CallLogSummaryRow, type InboundCallRow, type LeadPatch, type LeadRow, type SmsSummaryRow,
} from "@/lib/db";
import { PREFERRED_LOCATIONS } from "@/lib/inquiry-schema";

// Turns database rows (lib/db.ts) into the dashboard's Snapshot / LeadDetail shapes.

const TZ = "America/Los_Angeles";
const LOCATIONS: readonly string[] = PREFERRED_LOCATIONS;
const DEFAULT_LOCATION = "Laguna Niguel";

/** Visit length by visit type; 30 min only for old v1 rows that carry no length or type. */
const VISIT_MINUTES: Record<string, number> = { evaluation: 60, follow_up: 45 };
const V1_VISIT_MINUTES = 30;

const PRACTITIONER_FOR_LOCATION: Record<string, string> = {
  "Laguna Niguel": "laguna-niguel", "Dana Point": "dana-point", "Mission Viejo": "mission-viejo", "Fort Fitness - Laguna Hills": "fort-fitness",
};

/** Appointment as the schedule view expects it (see components/dashboard/appointment-data.ts). */
export type DashboardAppointment = {
  id: string; lead_id: string; full_name: string; start_utc: string; location: string;
  practitioner_id: string; duration_minutes: number; case_title: string; state: string; type: string;
};

const str = (v: unknown) => (v == null ? "" : String(v));
const shortId = (id: string) => id.replace(/-/g, "").slice(0, 6).toUpperCase();
const isActive = (appointment: AppointmentRow) => appointment.status !== "cancelled";

// ---- Stages ----

/** queue_status (+ lead_outcome) → dashboard stage */
function stageFor(queueStatus: string, outcome: string | null): LeadStage {
  if (queueStatus === "new") return "new";
  if (queueStatus === "message_sent" || queueStatus === "in_progress") return "cadence";
  if (queueStatus === "manual_follow_up") return "attention";
  if (queueStatus === "complete") return outcome === "booked" ? "booked" : "closed";
  return "attention";
}

/** dashboard stage → fields to write on leads */
function leadPatchForStage(stage: LeadStage): LeadPatch {
  const updated_at = new Date().toISOString();
  switch (stage) {
    case "new": return { queue_status: "new", lead_outcome: null, call_attempts: 0, sms_sent_at: null, updated_at };
    case "cadence": return { queue_status: "message_sent", updated_at };
    case "attention": return { queue_status: "manual_follow_up", lead_outcome: "manual", updated_at };
    case "booked": return { queue_status: "complete", lead_outcome: "booked", updated_at };
    case "closed": return { queue_status: "complete", lead_outcome: "not_interested", updated_at };
  }
}

function inboundStatusForStage(stage: LeadStage): string {
  return stage === "booked" || stage === "closed" ? "complete" : "manual_follow_up";
}

// ---- Row → dashboard shapes ----

function nextStep(stage: LeadStage, row: LeadRow): string {
  if (stage === "new") return "Intro text, then scheduling call";
  if (stage === "cadence") return Number(row.call_attempts ?? 0) > 0 ? "Follow-up call" : "Scheduling call";
  if (stage === "attention") return row.callback_requested_at ? "Call back at requested time" : "Staff follow-up";
  if (stage === "booked") return "Appointment confirmed";
  return "Outreach complete";
}

function leadFromRow(row: LeadRow): Lead {
  const stage = stageFor(str(row.queue_status), row.lead_outcome ?? null);
  return {
    id: row.id,
    display_id: `RPT-${shortId(row.id)}`,
    full_name: str(row.full_name) || "Unknown",
    phone: row.phone ?? null,
    email: row.email ?? null,
    source: str(row.source_campaign) || "website_form",
    status: str(row.queue_status),
    stage,
    cadence_state: stage === "booked" || stage === "closed" ? "completed" : "active",
    needs_review: stage === "attention",
    review_reason: stage === "attention" ? (str(row.callback_notes) || str(row.notes) || "Needs staff follow-up") : null,
    next_event_id: null,
    next_step: nextStep(stage, row),
    next_channel: stage === "new" ? "sms" : stage === "cadence" ? "call" : null,
    next_scheduled_for: row.callback_requested_at ?? null,
    created_at: str(row.created_at),
    last_contacted_at: row.last_called_at ?? row.sms_sent_at ?? null,
    location: row.preferred_location ?? undefined,
    cadence_progress: Number(row.call_attempts ?? 0),
    cadence_total: 3,
    cadence_version_name: "Rausch outreach",
    owner: "Unassigned",
    lead_type: (row.service_of_interest ?? undefined) as Lead["lead_type"],
    is_test: false,
    number_block: null,
  };
}

function leadFromInbound(row: InboundCallRow): Lead {
  const stage: LeadStage = row.crm_status === "complete" ? (row.appointment_id ? "booked" : "closed") : "attention";
  const number = str(row.caller_number);
  return {
    id: row.id,
    display_id: `IN-${shortId(row.id)}`,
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
    last_contacted_at: row.ended_at ?? row.started_at ?? null,
    location: row.location ?? undefined,
    cadence_progress: 0,
    cadence_total: 0,
    owner: "Unassigned",
    lead_type: (row.route ?? "General inquiry") as Lead["lead_type"],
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

const clockMinutes = (time: string) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };

/** Stored length → visit type → end_time minus start → v1 default. */
function visitMinutes(row: AppointmentRow): number {
  if (row.duration_minutes && row.duration_minutes > 0) return row.duration_minutes;
  const byType = VISIT_MINUTES[str(row.visit_type).toLowerCase()];
  if (byType) return byType;
  if (row.end_time && row.appointment_time) {
    const span = clockMinutes(row.end_time) - clockMinutes(row.appointment_time);
    if (span > 0) return span;
  }
  return V1_VISIT_MINUTES;
}

function appointmentFromRow(row: AppointmentRow): DashboardAppointment {
  const location = str(row.location) || DEFAULT_LOCATION;
  return {
    id: row.id, lead_id: str(row.lead_id), full_name: str(row.patient_name) || "Patient",
    start_utc: laToUtc(str(row.appointment_date), str(row.appointment_time).slice(0, 5)),
    location, practitioner_id: PRACTITIONER_FOR_LOCATION[location] ?? PRACTITIONER_FOR_LOCATION[DEFAULT_LOCATION],
    duration_minutes: visitMinutes(row), case_title: str(row.service) || "Evaluation", state: str(row.status) || "scheduled",
    type: str(row.service) || "Evaluation",
  };
}

function metricsFor(leads: Lead[], calls: CallLogSummaryRow[], messages: SmsSummaryRow[], appointments: AppointmentRow[]): Metrics {
  const outbound = messages.filter((m) => m.direction === "outbound" || m.role === "assistant");
  const completed = calls.filter((c) => /complete|ended|answered|booked/i.test(str(c.call_status) + str(c.outcome)));
  const seconds = calls.reduce((n, c) => n + Number(c.duration_seconds ?? 0), 0);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  return {
    total_leads: leads.length, messages_sent: outbound.length, messages_delivered: outbound.length, messages_failed: 0,
    messages_pending: 0, messages_delivery_rate: pct(outbound.length, outbound.length),
    calls_completed: completed.length, calls_completion_rate: pct(completed.length, calls.length),
    calls_reached_rate: pct(completed.length, calls.length), voice_minutes: Math.round(seconds / 60), voice_seconds: seconds,
    voice_cost: 0, calls_logged: calls.length, booked_appointments: appointments.filter(isActive).length,
    staff_handoffs: leads.filter((l) => l.stage === "attention").length,
    review_rate: pct(leads.filter((l) => l.needs_review).length, leads.length),
    booked_rate: pct(leads.filter((l) => l.stage === "booked").length, leads.length),
  };
}

// ---- Public API (used by app/api/crm/*) ----

export async function buildRealSnapshot() {
  const rows = await loadSnapshotRows();
  const leads = [...rows.leads.map(leadFromRow), ...rows.inboundCalls.map(leadFromInbound)];
  const counts: Record<LeadStage, number> = { new: 0, cadence: 0, attention: 0, booked: 0, closed: 0 };
  for (const lead of leads) counts[lead.stage]++;
  const activeAppointments = rows.appointments.filter(isActive);
  const byLocation = Object.fromEntries(LOCATIONS.map((location) => {
    const local = leads.filter((l) => l.location === location);
    const ids = new Set(local.map((l) => l.id));
    return [location, metricsFor(
      local,
      rows.callLogs.filter((c) => ids.has(str(c.lead_id))),
      rows.smsMessages.filter((m) => ids.has(str(m.lead_id))),
      activeAppointments.filter((a) => a.location === location),
    )];
  }));
  return {
    counts, leads,
    appointments: activeAppointments.map(appointmentFromRow),
    metrics: metricsFor(leads, rows.callLogs, rows.smsMessages, activeAppointments),
    metrics_by_location: byLocation,
    system: { provider_queue: 0, handoff_queue: counts.attention, unknown_events: 0, review_queue: counts.attention },
    generated_at: new Date().toISOString(),
  };
}

export async function buildRealLeadDetail(id: string): Promise<LeadDetail | null> {
  const [leadRow, inboundRow] = await Promise.all([getLead(id), getInboundCall(id)]);
  if (!leadRow && !inboundRow) return null;
  const lead = leadRow ? leadFromRow(leadRow) : leadFromInbound(inboundRow!);
  const activity = leadRow ? await loadLeadActivity(id) : { callLogs: [], smsMessages: [], appointments: [] };

  const callRows: CallLogRow[] = inboundRow && !leadRow
    ? [{ id: inboundRow.id, lead_id: null, called_at: inboundRow.started_at, created_at: inboundRow.created_at, duration_seconds: inboundRow.duration_seconds, call_status: "inbound", outcome: inboundRow.crm_status, notes: inboundRow.notes }]
    : activity.callLogs;
  const calls = callRows
    .sort((a, b) => str(a.called_at ?? a.created_at).localeCompare(str(b.called_at ?? b.created_at)))
    .map((c) => ({
      id: c.id, dialed_at: c.called_at ?? c.created_at, duration_seconds: Number(c.duration_seconds ?? 0),
      answer_state: str(c.call_status) || "completed", ended_reason: str(c.outcome) || str(c.call_status),
      summary_text: str(c.notes) || "No summary recorded for this call.", transcript_text: str(c.notes) || "Transcript not stored for this call.",
    }));
  const messages = activity.smsMessages.map((m) => {
    const inbound = m.direction === "inbound" || m.role === "user";
    return { id: m.id, direction: inbound ? "inbound" : "outbound", occurred_at: m.created_at, body: str(m.message), delivery_status: inbound ? "received" : "delivered" };
  });
  const appointments = activity.appointments.map(appointmentFromRow);

  const timeline: ActivityEntry[] = [
    { id: `${id}-created`, action: "lead.created", occurred_at: lead.created_at, actor_type: "automation", actor_name: "Website form", category: "employee", title: lead.source === "inbound_call" ? "Inbound call received" : "Lead submitted", details: { location: lead.location, service: lead.lead_type } } satisfies ActivityEntry,
    ...messages.map((m): ActivityEntry => ({ id: `${m.id}-a`, action: "message", occurred_at: str(m.occurred_at), actor_type: "automation", actor_name: "Rausch SMS", category: "messages", title: m.direction === "inbound" ? "Text received" : "Text sent", details: {} })),
    ...calls.map((c): ActivityEntry => ({ id: `${c.id}-a`, action: "call", occurred_at: str(c.dialed_at), actor_type: "automation", actor_name: "Elliot (voice agent)", category: "calls", title: "Call completed", details: { outcome: c.ended_reason } })),
    ...appointments.map((a): ActivityEntry => ({ id: `${a.id}-a`, action: "appointment.created", occurred_at: a.start_utc, actor_type: "automation", actor_name: "Elliot (voice agent)", category: "appointments", title: "Appointment booked", details: { location: a.location } })),
  ].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  return {
    lead: { ...lead, timezone: TZ, do_not_contact: false, notes: leadRow?.notes ?? inboundRow?.notes ?? null },
    events: [], messages, calls, appointments, history: [], activity: timeline, cadence_actions: [], cadence_version: null,
  };
}

/** Moves a website lead or an inbound call to a dashboard stage. False when the id matches neither. */
export async function setLeadStage(id: string, stage: LeadStage): Promise<boolean> {
  if (await updateLead(id, leadPatchForStage(stage))) return true;
  return updateInboundCall(id, { crm_status: inboundStatusForStage(stage), updated_at: new Date().toISOString() });
}

export async function createLeadFromDashboard(body: Record<string, unknown>): Promise<Lead> {
  const fullName = `${str(body.first_name).trim()} ${str(body.last_name).trim()}`.trim();
  const phone = str(body.phone).trim();
  if (!fullName || !/^\+\d{11,15}$/.test(phone)) throw new Error("Enter a full name and a valid phone number.");
  const location = LOCATIONS.includes(str(body.location)) ? str(body.location) : DEFAULT_LOCATION;
  const row = await insertLead({
    full_name: fullName, phone, email: body.email ? str(body.email).trim().toLowerCase() : null,
    service_of_interest: str(body.lead_type) || "Physical Therapy", preferred_location: location,
    source_campaign: body.referred_by ? `Dashboard · ${str(body.referred_by)}` : "Dashboard",
    queue_status: "new", call_attempts: 0,
  });
  return leadFromRow(row);
}
