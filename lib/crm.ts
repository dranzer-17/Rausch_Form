import "server-only";
import type { Lead, LeadDetail, LeadStage, Snapshot } from "@/components/dashboard/dashboard-data";
import {
  addDays, buildAppointmentContext, bookedMetrics, clinicDay, buildMessages, buildTimeline, callSessionFromInbound, callSessionFromLog, callsOfSameCaller, linkedVisitsById,
  buildLiveVisitIndex, inboundCancelledIds, isSingleCallerPhone, newestFirst, phoneLast10, pickNextVisit, stageWithVisits,
  toCalendarAppointments, toClinicians, toClinics, visitCaseResolver,
} from "@/lib/crm-shape";
import {
  getInboundCall, getLead, insertLead, loadCaseAppointments, loadInboundCallsByPhone, loadInboundCallsForAppointments,
  loadCallTranscripts, loadLeadActivity, loadLeadNotifications,
  loadReferenceRows, loadSnapshotRows, updateInboundCall, updateLead, APPOINTMENT_WINDOW_DAYS,
  type AppointmentRow, type CallLogRow, type InboundCallRow, type LeadPatch, type LeadRow, type SmsRow,
} from "@/lib/db";
import { PREFERRED_LOCATIONS } from "@/lib/inquiry-schema";

// Loads rows (lib/db.ts) and hands them to the pure mappers (lib/crm-shape.ts) to build the
// dashboard's Snapshot / LeadDetail shapes. Only orchestration and lead-stage rules live here.

const TZ = "America/Los_Angeles";
const LOCATIONS: readonly string[] = PREFERRED_LOCATIONS;
/** Location for a staff-added lead whose form value is not a known clinic. */
const DEFAULT_LEAD_LOCATION = "Laguna Niguel";

const str = (v: unknown) => (v == null ? "" : String(v));
const shortId = (id: string) => id.replace(/-/g, "").slice(0, 6).toUpperCase();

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

const VISIT_CANCELLED = "Visit cancelled";

function nextStep(stage: LeadStage, row: LeadRow): string {
  if (stage === "new") return "Intro text, then scheduling call";
  if (stage === "cadence") return Number(row.call_attempts ?? 0) > 0 ? "Follow-up call" : "Scheduling call";
  if (stage === "attention") return row.callback_requested_at ? "Call back at requested time" : "Staff follow-up";
  if (stage === "booked") return "Appointment confirmed";
  return "Outreach complete";
}

/** `hasLiveVisit`: see stageWithVisits (undefined = the lead has no linked visit rows). */
function leadFromRow(row: LeadRow, hasLiveVisit?: boolean): Lead {
  const { stage, visitCancelled } = stageWithVisits(stageFor(str(row.queue_status), row.lead_outcome ?? null), hasLiveVisit);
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
    next_step: visitCancelled ? VISIT_CANCELLED : nextStep(stage, row),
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

function leadFromInbound(row: InboundCallRow, hasLiveVisit?: boolean): Lead {
  const stored: LeadStage = row.crm_status === "complete" ? (row.appointment_id ? "booked" : "closed") : "attention";
  const { stage, visitCancelled } = stageWithVisits(stored, hasLiveVisit);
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
    next_step: visitCancelled ? VISIT_CANCELLED
      : stage === "attention" ? "Staff follow-up" : stage === "booked" ? "Appointment confirmed" : "Call handled",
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

// ---- Public API (used by app/api/crm/*) ----

/** The live part of the dashboard snapshot. cadence/templates/providers stay demo (see dashboard-client.ts). */
export type LiveSnapshot = Omit<Snapshot, "cadence" | "templates" | "providers">;

export async function buildRealSnapshot(): Promise<LiveSnapshot> {
  const appointmentsFrom = addDays(clinicDay(new Date()), -APPOINTMENT_WINDOW_DAYS);
  const rows = await loadSnapshotRows(appointmentsFrom);
  const live = buildLiveVisitIndex(rows.visitLinks);
  const leads = [
    ...rows.leads.map((row) => leadFromRow(row, live.byLead.get(row.id))),
    ...rows.inboundCalls.map((row) => leadFromInbound(row, row.appointment_id ? live.byAppointment.get(row.appointment_id) : undefined)),
  ];
  const counts: Record<LeadStage, number> = { new: 0, cadence: 0, attention: 0, booked: 0, closed: 0 };
  for (const lead of leads) counts[lead.stage]++;
  const appointments = toCalendarAppointments(rows.appointments, buildAppointmentContext(rows));
  const clinics = toClinics(rows.clinics);
  const locations = clinics.length ? clinics.map((clinic) => clinic.label) : LOCATIONS;
  const clinicOfLabel = new Map(clinics.map((clinic) => [clinic.label, clinic.name]));
  const caseOfVisit = visitCaseResolver(rows.visitLinks, rows.inboundCalls);
  const notifications = rows.notifications.map((n) => ({ ...n, case_id: n.lead_id ?? caseOfVisit(n.appointment_id) }));
  const byLocation = Object.fromEntries(locations.map((location) => {
    const local = leads.filter((l) => l.location === location);
    const ids = new Set(local.map((l) => l.id));
    const clinic = clinicOfLabel.get(location) ?? location;
    return [location, bookedMetrics(
      local,
      rows.callLogs.filter((c) => ids.has(str(c.lead_id))),
      {
        conversations: rows.smsMessages.filter((m) => ids.has(str(m.lead_id))),
        notifications: notifications.filter((n) => n.case_id !== null && ids.has(n.case_id)),
      },
      appointments.filter((a) => a.clinic === clinic),
    )];
  }));
  return {
    counts, leads, appointments, clinics,
    appointments_from: appointmentsFrom,
    clinicians: toClinicians(rows.clinicians),
    metrics: bookedMetrics(leads, rows.callLogs, { conversations: rows.smsMessages, notifications }, appointments),
    metrics_by_location: byLocation,
    system: { provider_queue: 0, handoff_queue: counts.attention, unknown_events: 0, review_queue: counts.attention },
    generated_at: new Date().toISOString(),
  };
}

/**
 * Calls, visits and texts of one case. Inbound-only leads are linked through appointment_id
 * and phone (LW-3); the phone fallback is used only when the phone has one named caller.
 * `linkedInbound` = inbound calls that touched any of the visits (who booked / cancelled them).
 */
async function loadCaseRows(id: string, leadRow: LeadRow | null, inboundRow: InboundCallRow | null) {
  let callLogs: CallLogRow[] = [];
  let smsMessages: SmsRow[] = [];
  let inboundCalls: InboundCallRow[] = [];
  let appointments: AppointmentRow[];
  if (leadRow) {
    const [activity, rows] = await Promise.all([
      loadLeadActivity(id),
      loadCaseAppointments({ leadId: id, appointmentIds: [], phoneLast10: null }),
    ]);
    ({ callLogs, smsMessages } = activity);
    appointments = rows;
  } else {
    const phone = phoneLast10(inboundRow!.caller_number);
    const byPhone = phone ? await loadInboundCallsByPhone(phone) : [];
    inboundCalls = callsOfSameCaller(inboundRow!, byPhone);
    appointments = await loadCaseAppointments({
      leadId: null,
      appointmentIds: inboundCalls.flatMap((call) => (call.appointment_id ? [call.appointment_id] : [])),
      phoneLast10: phone && isSingleCallerPhone([inboundRow!, ...byPhone]) ? phone : null,
    });
  }
  const touching = await loadInboundCallsForAppointments(appointments.map((a) => a.id));
  const linkedInbound = [...inboundCalls, ...touching.filter((call) => !inboundCalls.some((own) => own.id === call.id))];
  return { callLogs, smsMessages, inboundCalls, appointments, linkedInbound };
}

export async function buildRealLeadDetail(id: string): Promise<LeadDetail | null> {
  const [leadRow, inboundRow] = await Promise.all([getLead(id), getInboundCall(id)]);
  if (!leadRow && !inboundRow) return null;
  const [reference, caseRows] = await Promise.all([loadReferenceRows(), loadCaseRows(id, leadRow, inboundRow)]);
  // Same visit-aware stage as the board: the case rows hold every chain the snapshot index would follow.
  const live = buildLiveVisitIndex(caseRows.appointments);
  const lead = leadRow
    ? leadFromRow(leadRow, live.byLead.get(id))
    : leadFromInbound(inboundRow!, inboundRow!.appointment_id ? live.byAppointment.get(inboundRow!.appointment_id) : undefined);
  const [notifications, transcripts] = await Promise.all([
    loadLeadNotifications(leadRow ? id : null, caseRows.appointments.map((a) => a.id)),
    loadCallTranscripts(caseRows.callLogs.map((call) => call.id), caseRows.inboundCalls.map((call) => call.id)),
  ]);

  const ctx = buildAppointmentContext({
    ...reference, appointments: caseRows.appointments, leads: leadRow ? [leadRow] : [], inboundCalls: caseRows.linkedInbound, callLogs: caseRows.callLogs,
  });
  const appointments = newestFirst(toCalendarAppointments(caseRows.appointments, ctx), (a) => a.start_utc);
  const visits = linkedVisitsById(caseRows.appointments);
  const calls = newestFirst(
    [
      ...caseRows.callLogs.map((call) => callSessionFromLog(call, transcripts.callLogs.get(call.id))),
      ...caseRows.inboundCalls.map((call) => callSessionFromInbound(call, call.appointment_id ? visits.get(call.appointment_id) : null, transcripts.inbound.get(call.id))),
    ],
    (call) => call.started_at,
  );
  const messages = buildMessages(caseRows.smsMessages, notifications);
  const timeline = buildTimeline({
    leadId: id,
    submitted: leadRow ? { at: lead.created_at, source: lead.source, detail: [lead.lead_type, lead.location].filter(Boolean).join(" · ") || null } : null,
    calls, messages, appointments,
    cancelledAt: new Map(caseRows.appointments.flatMap((a) => (a.cancelled_at ? [[a.id, a.cancelled_at] as const] : []))),
    cancelledByInbound: inboundCancelledIds(caseRows.linkedInbound, visits),
  });

  return {
    lead: { ...lead, timezone: TZ, do_not_contact: false, notes: leadRow?.notes ?? inboundRow?.notes ?? null },
    events: [], messages, calls, appointments,
    next_visit_id: pickNextVisit(appointments, new Date())?.id ?? null,
    timeline, history: [], cadence_actions: [], cadence_version: null,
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
  const location = LOCATIONS.includes(str(body.location)) ? str(body.location) : DEFAULT_LEAD_LOCATION;
  const row = await insertLead({
    full_name: fullName, phone, email: body.email ? str(body.email).trim().toLowerCase() : null,
    service_of_interest: str(body.lead_type) || "Physical Therapy", preferred_location: location,
    source_campaign: body.referred_by ? `Dashboard · ${str(body.referred_by)}` : "Dashboard",
    queue_status: "new", call_attempts: 0,
  });
  return leadFromRow(row);
}
