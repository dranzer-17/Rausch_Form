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
  patient_name: string | null;
  service: string | null;
  location: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  end_time: string | null;
  status: string | null;
  visit_type: string | null;
  duration_minutes: number | null;
};

/** Snapshot needs only what the metrics count. */
export type CallLogSummaryRow = { lead_id: string | null; call_status: string | null; outcome: string | null; duration_seconds: number | null };
export type CallLogRow = CallLogSummaryRow & { id: string; called_at: string | null; created_at: string | null; notes: string | null };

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
export type SnapshotRows = {
  leads: LeadRow[];
  inboundCalls: InboundCallRow[];
  appointments: AppointmentRow[];
  callLogs: CallLogSummaryRow[];
  smsMessages: SmsSummaryRow[];
};

/** A staff login (table staff_users). password_hash is bcrypt. */
export type StaffUserRow = { id: string; email: string; password_hash: string; full_name: string | null; active: boolean };

// ---- Column lists (no select *) ----

const LEAD_COLUMNS = ["id", "full_name", "phone", "email", "service_of_interest", "preferred_location", "source_campaign", "queue_status", "lead_outcome", "call_attempts", "last_called_at", "sms_sent_at", "callback_requested_at", "callback_notes", "notes", "created_at"];
const INBOUND_COLUMNS = ["id", "crm_status", "appointment_id", "caller_name", "caller_number", "location", "route", "notes", "duration_seconds", "started_at", "ended_at", "created_at"];
const APPOINTMENT_COLUMNS = ["id", "lead_id", "patient_name", "service", "location", "appointment_date", "appointment_time", "end_time", "status", "visit_type", "duration_minutes"];
const CALL_SUMMARY_COLUMNS = ["lead_id", "call_status", "outcome", "duration_seconds"];
const CALL_COLUMNS = ["id", "called_at", "created_at", "notes", ...CALL_SUMMARY_COLUMNS];
const SMS_SUMMARY_COLUMNS = ["lead_id", "direction", "role"];
const SMS_COLUMNS = ["id", "message", "created_at", ...SMS_SUMMARY_COLUMNS];

/** Snapshot call/SMS metrics cover this many recent days, so the tables are never read in full. */
export const ACTIVITY_WINDOW_DAYS = 90;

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

export async function loadSnapshotRows(): Promise<SnapshotRows> {
  const db = sql();
  const since = windowStart(ACTIVITY_WINDOW_DAYS);
  const [leads, inboundCalls, appointments, callLogs, smsMessages] = await Promise.all([
    readAll<LeadRow>("leads", db`select ${db(LEAD_COLUMNS)} from leads order by created_at desc, id`),
    readAll<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls order by created_at desc, id`),
    // NULL status counts as active, so "<> cancelled" alone would drop those rows.
    readAll<AppointmentRow>("appointments", db`select ${db(APPOINTMENT_COLUMNS)} from appointments
      where status is null or status <> 'cancelled' order by appointment_date, appointment_time, id`),
    readAll<CallLogSummaryRow>("call_logs", db`select ${db(CALL_SUMMARY_COLUMNS)} from call_logs where created_at >= ${since} order by id`),
    readAll<SmsSummaryRow>("sms_conversations", db`select ${db(SMS_SUMMARY_COLUMNS)} from sms_conversations where created_at >= ${since} order by id`),
  ]);
  return { leads, inboundCalls, appointments, callLogs, smsMessages };
}

export async function getLead(id: string): Promise<LeadRow | null> {
  const db = sql();
  return readOne<LeadRow>("leads", db`select ${db(LEAD_COLUMNS)} from leads where id = ${id}`);
}

export async function getInboundCall(id: string): Promise<InboundCallRow | null> {
  const db = sql();
  return readOne<InboundCallRow>("inbound_calls", db`select ${db(INBOUND_COLUMNS)} from inbound_calls where id = ${id}`);
}

/** Calls, texts and appointments for one lead (all time; one lead has few rows). */
export async function loadLeadActivity(leadId: string): Promise<{ callLogs: CallLogRow[]; smsMessages: SmsRow[]; appointments: AppointmentRow[] }> {
  const db = sql();
  const [callLogs, smsMessages, appointments] = await Promise.all([
    readAll<CallLogRow>("call_logs", db`select ${db(CALL_COLUMNS)} from call_logs where lead_id = ${leadId} order by created_at, id`),
    readAll<SmsRow>("sms_conversations", db`select ${db(SMS_COLUMNS)} from sms_conversations where lead_id = ${leadId} order by created_at, id`),
    readAll<AppointmentRow>("appointments", db`select ${db(APPOINTMENT_COLUMNS)} from appointments where lead_id = ${leadId}
      order by appointment_date, appointment_time, id`),
  ]);
  return { callLogs, smsMessages, appointments };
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
