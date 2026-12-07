import "server-only";
import postgres from "postgres";

// The ONLY module that reads or writes the Rausch database (leads, inbound calls,
// appointments, call logs, SMS). Pages and API routes call these functions and never
// touch a database client directly. Backed by plain Postgres (`postgres` driver) on the
// server-only DATABASE_URL. Rows come back through json_agg/row_to_json, so dates, times
// and numbers have exactly the JSON shapes PostgREST (Supabase) returned before.

// ---- Row shapes (only the columns the dashboard and form use) ----

export type LeadRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  service_of_interest: string | null;
  preferred_location: string | null;
  source_campaign: string | null;
  queue_status: string | null;
  lead_outcome: string | null;
  call_attempts: number | null;
  last_called_at: string | null;
  sms_sent_at: string | null;
  callback_requested_at: string | null;
  callback_notes: string | null;
  notes: string | null;
  created_at: string | null;
};

export type InboundCallRow = {
  id: string;
  call_id: string | null;
  crm_status: string | null;
  appointment_id: string | null;
  caller_name: string | null;
  caller_number: string | null;
  location: string | null;
  route: string | null;
  notes: string | null;
  duration_seconds: number | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string | null;
};

export type AppointmentRow = {
  id: string;
  lead_id: string | null;
  tebra_appointment_id: string | null;
  patient_name: string | null;
  patient_phone: string | null;
  service: string | null;
  location: string | null;
  tebra_service_location_id: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  end_time: string | null;
  status: string | null;
  visit_type: string | null;
  duration_minutes: number | null;
  tebra_provider_id: number | null;
  provider_name: string | null;
  rescheduled_from_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  cancelled_at: string | null;
};

/** The few columns needed to tell whether a case still has a live visit (all time). */
export type VisitLinkRow = Pick<AppointmentRow, "id" | "lead_id" | "rescheduled_from_id" | "status">;

export type ClinicRow = { tebra_location_id: number; name: string; tebra_location_name: string | null; lead_location_label: string | null };
export type ClinicianRow = { tebra_provider_id: number; full_name: string; degree: string | null; active: boolean };
export type VisitTypeRow = { code: string; label: string | null; duration_minutes: number | null };

/** Lookup tables every appointment mapping needs (all small). */
export type ReferenceRows = { clinics: ClinicRow[]; clinicians: ClinicianRow[]; visitTypes: VisitTypeRow[] };

/** Snapshot needs only what the metrics count. */
export type CallLogSummaryRow = { lead_id: string | null; call_status: string | null; outcome: string | null; duration_seconds: number | null };
/** structured_output is the post-call analysis JSON written by the backend webhook (shape in lib/crm-shape.ts). */
export type CallLogRow = CallLogSummaryRow & {
  id: string; called_at: string | null; created_at: string | null; notes: string | null;
  call_direction: string | null; structured_output: Record<string, unknown> | null;
  /** Vapi call start/end (migration 009); null on rows logged before it. */
  started_at: string | null; ended_at: string | null;
};

/** Raw transcript jsonb by row id (shape checked in lib/crm-shape.ts parseTranscript). Rows without one are left out. */
export type CallTranscripts = { callLogs: Map<string, unknown>; inbound: Map<string, unknown> };

/** Snapshot needs only what the SMS metrics count. */
export type NotificationSummaryRow = {
  lead_id: string | null; appointment_id: string | null; notification_type: string | null; channel: string | null; status: string | null;
};
/** An SMS the backend tried to send (booking/reschedule/cancel confirmations, intro texts). */
export type NotificationRow = NotificationSummaryRow & { id: string; error: string | null; created_at: string | null };

export type SmsSummaryRow = { lead_id: string | null; direction: string | null; role: string | null };
export type SmsRow = SmsSummaryRow & { id: string; message: string | null; created_at: string | null };

export type LeadPatch = Partial<Pick<LeadRow, "queue_status" | "lead_outcome" | "call_attempts" | "sms_sent_at">> & { updated_at: string };
export type InboundCallPatch = { crm_status: string; updated_at: string };
export type NewLead = {
  full_name: string;
  phone: string;
  email: string | null;
  service_of_interest: string;
  preferred_location: string;
  source_campaign: string | null;
  queue_status: "new";
  call_attempts: number;
};

/** Everything one dashboard refresh needs, loaded in one call. */
export type SnapshotRows = ReferenceRows & {
  leads: LeadRow[];
  inboundCalls: InboundCallRow[];
  appointments: AppointmentRow[];
  /** Every appointment ever (4 small columns), for the booked-vs-cancelled lead stage. */
  visitLinks: VisitLinkRow[];
  callLogs: CallLogSummaryRow[];
  smsMessages: SmsSummaryRow[];
  /** SMS sends logged by the backend in the activity window. */
  notifications: NotificationSummaryRow[];
};

/** A staff login (table staff_users). password_hash is bcrypt. */
export type StaffUserRow = { id: string; email: string; password_hash: string; full_name: string | null; active: boolean };

// ---- Column lists (no select *) ----

const LEAD_COLUMNS = ["id", "full_name", "phone", "email", "service_of_interest", "preferred_location", "source_campaign", "queue_status", "lead_outcome", "call_attempts", "last_called_at", "sms_sent_at", "callback_requested_at", "callback_notes", "notes", "created_at"];
const INBOUND_COLUMNS = ["id", "call_id", "crm_status", "appointment_id", "caller_name", "caller_number", "location", "route", "notes", "duration_seconds", "started_at", "ended_at", "created_at"];
const APPOINTMENT_COLUMNS = [
  "id", "lead_id", "tebra_appointment_id", "patient_name", "patient_phone", "service", "location", "tebra_service_location_id",
  "appointment_date", "appointment_time", "end_time", "status", "visit_type", "duration_minutes", "tebra_provider_id", "provider_name",
  "rescheduled_from_id", "created_at", "updated_at", "cancelled_at",
];
const CALL_SUMMARY_COLUMNS = ["lead_id", "call_status", "outcome", "duration_seconds"];
const CALL_COLUMNS = ["id", "called_at", "created_at", "notes", "call_direction", "structured_output", "started_at", "ended_at", ...CALL_SUMMARY_COLUMNS];
const SMS_SUMMARY_COLUMNS = ["lead_id", "direction", "role"];
const SMS_COLUMNS = ["id", "message", "created_at", ...SMS_SUMMARY_COLUMNS];

/** Snapshot call/SMS metrics cover this many recent days, so the tables are never read in full. */
export const ACTIVITY_WINDOW_DAYS = 90;
/** The calendar shows visits from this many days before today (clinic time) onward. */
export const APPOINTMENT_WINDOW_DAYS = 120;

// ---- Postgres implementation ----

type Sql = postgres.Sql;
type Fragment = postgres.PendingQuery<postgres.Row[]>;

// One small pool per server process (kept on globalThis so dev hot reloads do not leak pools).
const g = globalThis as typeof globalThis & { __rauschSql?: Sql };

function sql(): Sql {
  if (g.__rauschSql) return g.__rauschSql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL.");
  g.__rauschSql = postgres(url, { max: 5, idle_timeout: 30, connect_timeout: 10, max_lifetime: 60 * 30, onnotice: () => {} });
  return g.__rauschSql;
}

function fail(label: string, error: unknown): never {
  throw new Error(`${label}: ${error instanceof Error ? error.message : String(error)}`);
}

/** All rows of `inner` as PostgREST-style JSON objects, in the query's order. One round trip. */
async function readAll<T>(label: string, inner: Fragment): Promise<T[]> {
  try {
    const [row] = await sql()`select coalesce(json_agg(t), '[]'::json) as rows from (${inner}) t`;
    return (row?.rows ?? []) as T[];
  } catch (error) {
    fail(label, error);
  }
}

/** First row of `inner` as a JSON object, or null. */
async function readOne<T>(label: string, inner: Fragment): Promise<T | null> {
  try {
    const [row] = await sql()`select row_to_json(t) as row from (${inner}) t limit 1`;
    return (row?.row ?? null) as T | null;
  } catch (error) {
    fail(label, error);
  }
}

/** Drops undefined keys (supabase-js did this via JSON.stringify). */
function defined<T extends object>(patch: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
}

function windowStart(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

/** SQL for the last 10 digits of a phone column, so '+1 (949) 555-0100' and '9495550100' match. */
function last10(db: Sql, column: string): Fragment {
  return db`right(regexp_replace(${db(column)}, '[^0-9]', '', 'g'), 10)`;
}

/** Active clinics, all clinicians and visit types. */
export async function loadReferenceRows(): Promise<ReferenceRows> {
  const db = sql();
  const [clinics, clinicians, visitTypes] = await Promise.all([
    readAll<ClinicRow>("clinics", db`select tebra_location_id, name, tebra_location_name, lead_location_label
      from clinics where active order by tebra_location_id`),
    readAll<ClinicianRow>("clinicians", db`select tebra_provider_id, full_name, degree, active from clinicians order by full_name`),
    readAll<VisitTypeRow>("visit_types", db`select code, label, duration_minutes from visit_types order by code`),
  ]);
  return { clinics, clinicians, visitTypes };
}

/** `appointmentsFrom` (YYYY-MM-DD, clinic time) is the first calendar day loaded; see APPOINTMENT_WINDOW_DAYS. */
export async function loadSnapshotRows(appointmentsFrom: string): Promise<SnapshotRows> {
  const db = sql();
  const since = windowStart(ACTIVITY_WINDOW_DAYS);
  const [reference, leads, inboundCalls, appointments, visitLinks, callLogs, smsMessages, notifications] = await Promise.all([
    loadReferenceRows(),
    readAll<LeadRow>("leads", db`select ${db(LEAD_COLUMNS)} from leads order by created_at desc, id`),
    readAll<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls order by created_at desc, id`),
    // Every status (cancelled and old rescheduled slots show on the calendar); metrics filter later.
    readAll<AppointmentRow>("appointments", db`select ${db(APPOINTMENT_COLUMNS)} from appointments
      where appointment_date >= ${appointmentsFrom}::date
      order by appointment_date, appointment_time, id`),
    readAll<VisitLinkRow>("appointments", db`select id, lead_id, rescheduled_from_id, status from appointments order by id`),
    readAll<CallLogSummaryRow>("call_logs", db`select ${db(CALL_SUMMARY_COLUMNS)} from call_logs where created_at >= ${since} order by id`),
    readAll<SmsSummaryRow>("sms_conversations", db`select ${db(SMS_SUMMARY_COLUMNS)} from sms_conversations where created_at >= ${since} order by id`),
    readAll<NotificationSummaryRow>("notification_log", db`select lead_id, appointment_id, notification_type, channel, status
      from notification_log where channel = 'sms' and created_at >= ${since} order by id`),
  ]);
  return { ...reference, leads, inboundCalls, appointments, visitLinks, callLogs, smsMessages, notifications };
}

export async function getLead(id: string): Promise<LeadRow | null> {
  const db = sql();
  return readOne<LeadRow>("leads", db`select ${db(LEAD_COLUMNS)} from leads where id = ${id}`);
}

export async function getInboundCall(id: string): Promise<InboundCallRow | null> {
  const db = sql();
  return readOne<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls where id = ${id}`);
}

/** AI calls and texts for one website lead (all time; one lead has few rows). */
export async function loadLeadActivity(leadId: string): Promise<{ callLogs: CallLogRow[]; smsMessages: SmsRow[] }> {
  const db = sql();
  const [callLogs, smsMessages] = await Promise.all([
    readAll<CallLogRow>("call_logs", db`select ${db(CALL_COLUMNS)} from call_logs where lead_id = ${leadId} order by created_at, id`),
    readAll<SmsRow>("sms_conversations", db`select ${db(SMS_COLUMNS)} from sms_conversations where lead_id = ${leadId} order by created_at, id`),
  ]);
  return { callLogs, smsMessages };
}

/** Every inbound call from a phone number (matched on its last 10 digits), newest first. */
export async function loadInboundCallsByPhone(phoneLast10: string): Promise<InboundCallRow[]> {
  const db = sql();
  return readAll<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls
    where ${last10(db, "caller_number")} = ${phoneLast10} order by created_at desc, id`);
}

/**
 * The visits that belong to one case: rows with this lead_id or one of `appointmentIds`,
 * plus every row reached through rescheduled_from_id in either direction (A -> B -> C).
 * When `phoneLast10` is given and nothing else matched, unlinked visits (lead_id null)
 * for that phone are used instead.
 */
export async function loadCaseAppointments(match: { leadId: string | null; appointmentIds: string[]; phoneLast10: string | null }): Promise<AppointmentRow[]> {
  const db = sql();
  const linked = await readAll<AppointmentRow>("appointments", db`
    with recursive chain(id) as (
      select id from appointments
        where (${match.leadId}::uuid is not null and lead_id = ${match.leadId}::uuid) or id = any(${match.appointmentIds}::uuid[])
      union
      select a.id from chain c
        join appointments x on x.id = c.id
        join appointments a on a.rescheduled_from_id = x.id or a.id = x.rescheduled_from_id
    )
    select ${db(APPOINTMENT_COLUMNS)} from appointments where id in (select id from chain)
    order by appointment_date, appointment_time, id`);
  if (linked.length || !match.phoneLast10) return linked;
  return readAll<AppointmentRow>("appointments", db`select ${db(APPOINTMENT_COLUMNS)} from appointments
    where lead_id is null and ${last10(db, "patient_phone")} = ${match.phoneLast10}
    order by appointment_date, appointment_time, id`);
}

/** Inbound calls linked to any of these visits (e.g. a reschedule or cancel call on a website lead's visit). */
export async function loadInboundCallsForAppointments(appointmentIds: string[]): Promise<InboundCallRow[]> {
  if (!appointmentIds.length) return [];
  const db = sql();
  return readAll<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls
    where appointment_id = any(${appointmentIds}::uuid[]) order by created_at desc, id`);
}

/**
 * Full transcripts for the calls of one open case. Kept out of the snapshot and the call
 * lists so the 60s poll never carries transcript text. Empty id lists skip the query.
 */
export async function loadCallTranscripts(callLogIds: string[], inboundIds: string[]): Promise<CallTranscripts> {
  const db = sql();
  type TranscriptRow = { id: string; transcript: unknown };
  const read = (table: "call_logs" | "inbound_calls", ids: string[]) => (ids.length
    ? readAll<TranscriptRow>(table, db`select id, transcript from ${db(table)}
        where id = any(${ids}::uuid[]) and transcript is not null`)
    : Promise.resolve([]));
  const [callLogs, inbound] = await Promise.all([read("call_logs", callLogIds), read("inbound_calls", inboundIds)]);
  const byId = (rows: TranscriptRow[]) => new Map(rows.map((row) => [row.id, row.transcript]));
  return { callLogs: byId(callLogs), inbound: byId(inbound) };
}

/** SMS send attempts logged by the backend for a lead or any of its visits, oldest first. */
export async function loadLeadNotifications(leadId: string | null, appointmentIds: string[]): Promise<NotificationRow[]> {
  const db = sql();
  return readAll<NotificationRow>("notification_log", db`select id, lead_id, appointment_id, notification_type, channel, status,
      payload->>'error' as error, created_at
    from notification_log
    where channel = 'sms' and ((${leadId}::uuid is not null and lead_id = ${leadId}::uuid) or appointment_id = any(${appointmentIds}::uuid[]))
    order by created_at, id`);
}

/** Returns false when no lead has this id. */
export async function updateLead(id: string, patch: LeadPatch): Promise<boolean> {
  const db = sql();
  try {
    const rows = await db`update leads set ${db(defined(patch))} where id = ${id} returning id`;
    return rows.length > 0;
  } catch (error) {
    fail("leads", error);
  }
}

/** Returns false when no inbound call has this id. */
export async function updateInboundCall(id: string, patch: InboundCallPatch): Promise<boolean> {
  const db = sql();
  try {
    const rows = await db`update inbound_calls set ${db(defined(patch))} where id = ${id} returning id`;
    return rows.length > 0;
  } catch (error) {
    fail("inbound_calls", error);
  }
}

export async function insertLead(row: NewLead): Promise<LeadRow> {
  const db = sql();
  let created: LeadRow | undefined;
  try {
    // A data-modifying CTE must be top level, so this does not go through readOne.
    const [result] = await db`with ins as (insert into leads ${db(defined(row))} returning ${db(LEAD_COLUMNS)})
      select row_to_json(ins) as row from ins`;
    created = result?.row as LeadRow | undefined;
  } catch (error) {
    fail("leads", error);
  }
  if (!created) throw new Error("leads: insert returned no row");
  return created;
}

// ---- Staff logins (auth reads these; nothing else does) ----

/** Case-insensitive email lookup. Includes the bcrypt hash: never log or return it to a client. */
export async function findStaffUserByEmail(email: string): Promise<StaffUserRow | null> {
  const db = sql();
  try {
    const [row] = await db<StaffUserRow[]>`select id::text as id, email, password_hash, full_name, active
      from staff_users where lower(email) = lower(${email}) limit 1`;
    return row ?? null;
  } catch (error) {
    fail("staff_users", error);
  }
}

/** The signed-in user, or null when the account was removed or deactivated. */
export async function getActiveStaffUser(id: string): Promise<{ id: string; email: string; full_name: string | null } | null> {
  const db = sql();
  try {
    const [row] = await db<{ id: string; email: string; full_name: string | null }[]>`select id::text as id, email, full_name
      from staff_users where id = ${id} and active limit 1`;
    return row ?? null;
  } catch (error) {
    fail("staff_users", error);
  }
}
