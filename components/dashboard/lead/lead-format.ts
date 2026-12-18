// Pure display helpers for the lead workspace tabs (no React, no DOM), so they
// can be unit-tested with node:test. Every time is shown in clinic time.
import type { AppointmentStatus, CalendarAppointment, CallOutcome, CallSession, LeadMessage, LeadStage, TimelineCategory, TimelineEntry } from '../dashboard-data.ts';
import { CLINIC_TZ, CLINIC_TZ_LABEL, clinicDateKey } from '../display.ts';

const DAY_MS = 86_400_000;

function format(value: string, options: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleString('en-US', { ...options, timeZone: CLINIC_TZ });
}

/** 'Tue, Nov 3, 2026' */
export function visitDayLabel(startUtc: string) {
  return format(startUtc, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/** '7:00 – 8:00 AM PT', or '11:30 AM – 12:15 PM PT' when the visit crosses noon. */
export function visitTimeRange(startUtc: string, endUtc: string) {
  const start = format(startUtc, { hour: 'numeric', minute: '2-digit' });
  const end = format(endUtc, { hour: 'numeric', minute: '2-digit' });
  if (start === '—' || end === '—') return start === '—' ? '—' : `${start} ${CLINIC_TZ_LABEL}`;
  const startHalf = start.slice(-2);
  const sameHalf = startHalf === end.slice(-2);
  return `${sameHalf ? start.slice(0, -3) : start} – ${end} ${CLINIC_TZ_LABEL}`;
}

/** 'Nov 3, 7:00 AM PT' */
export function visitShortLabel(startUtc: string) {
  const label = format(startUtc, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return label === '—' ? label : `${label} ${CLINIC_TZ_LABEL}`;
}

/** Whole clinic days from `todayKey` to `dayKey` (both YYYY-MM-DD). */
export function clinicDaysBetween(todayKey: string, dayKey: string) {
  return Math.round((Date.parse(`${dayKey}T12:00:00Z`) - Date.parse(`${todayKey}T12:00:00Z`)) / DAY_MS);
}

/** Small caps line above the hero date: 'Upcoming · in 2 days', 'Today', 'Last visit · 5 days ago'. */
export function visitKicker(visit: Pick<CalendarAppointment, 'date' | 'start_utc' | 'status'>, now = new Date()) {
  const days = clinicDaysBetween(clinicDateKey(now), visit.date);
  if (visit.status === 'cancelled') return 'Cancelled visit';
  if (Date.parse(visit.start_utc) < now.valueOf()) {
    return days === 0 ? 'Earlier today' : `Last visit · ${-days} day${days === -1 ? '' : 's'} ago`;
  }
  if (days === 0) return 'Upcoming · today';
  if (days === 1) return 'Upcoming · tomorrow';
  return `Upcoming · in ${days} days`;
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
};

/** The visit the hero card shows: the server's pick, else null. */
export function heroVisit(appointments: CalendarAppointment[], nextVisitId: string | null) {
  return nextVisitId ? appointments.find((item) => item.id === nextVisitId) ?? null : null;
}

/** Booking history order: newest visit first; for the same slot, the latest booking first (C, B, A of a reschedule chain). */
export function historyOrder(appointments: CalendarAppointment[]) {
  return [...appointments].sort((a, b) => b.start_utc.localeCompare(a.start_utc) || (b.booked_at ?? '').localeCompare(a.booked_at ?? ''));
}

/**
 * How a reschedule changed the visit, said from the side of `visit`:
 * 'from' on the new slot ("Moved from Nov 2, 7:00 AM PT"), 'to' on the old one.
 * A move that kept the time only changed the clinician, so it says that instead.
 */
export function rescheduleNote(visit: CalendarAppointment, other: CalendarAppointment | undefined, side: 'from' | 'to') {
  const verb = side === 'from' ? 'Moved from' : 'Moved to';
  if (!other) return `${verb} ${side === 'from' ? 'an earlier booking' : 'a new booking'}`;
  if (other.start_utc === visit.start_utc && other.clinician_name !== visit.clinician_name) {
    return `Same time, clinician changed ${side === 'from' ? 'from' : 'to'} ${other.clinician_name ?? 'Unassigned'}`;
  }
  return `${verb} ${visitShortLabel(other.start_utc)}`;
}

/**
 * True when the visit is older than the calendar's data window (snapshot.appointments_from),
 * so a calendar link would land on an empty day. Unknown window: assume it is shown.
 */
export function beforeCalendarWindow(visit: Pick<CalendarAppointment, 'date'>, appointmentsFrom: string | null | undefined) {
  return appointmentsFrom ? visit.date < appointmentsFrom : false;
}

export type CallBanner = { title: string; tone: 'booked' | 'rescheduled' | 'cancelled' | null };

const OUTCOME_BANNER: Partial<Record<CallOutcome, CallBanner>> = {
  booked: { title: 'Visit booked', tone: 'booked' },
  rescheduled: { title: 'Visit rescheduled', tone: 'rescheduled' },
  cancelled: { title: 'Visit cancelled', tone: 'cancelled' },
};

/** Heading of the call summary card: what the call did to the visit, else plain 'Key facts'. */
export function callBanner(call: Pick<CallSession, 'outcome'>): CallBanner {
  return OUTCOME_BANNER[call.outcome] ?? { title: 'Key facts', tone: null };
}

/** '3:33' for the call list, '—' when the length is unknown. */
export function callClock(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** '3 min 33 sec', '28 sec', or null when the length is unknown. */
export function callLength(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  return minutes ? `${minutes} min ${whole % 60} sec` : `${whole} sec`;
}

export type OutcomeTone = 'ok' | 'muted' | 'warn' | 'info' | 'danger';

export const OUTCOME_TONE: Record<CallOutcome, OutcomeTone> = {
  booked: 'ok',
  rescheduled: 'warn',
  cancelled: 'danger',
  no_answer: 'muted',
  needs_staff: 'warn',
  answered: 'info',
};

/** Which call opens first: the one named in the URL, else the booked call, else the newest. */
export function initialCallId(calls: Array<{ id: string; outcome: CallOutcome }>, requested: string | null) {
  if (requested && calls.some((call) => call.id === requested)) return requested;
  return (calls.find((call) => call.outcome === 'booked') ?? calls[0])?.id ?? null;
}

export type TimelineFilter = 'all' | Exclude<TimelineCategory, 'lead'>;

export const TIMELINE_FILTERS: Array<{ key: TimelineFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'calls', label: 'Calls' },
  { key: 'texts', label: 'Texts' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'staff', label: 'Staff' },
];

export function timelineCounts(entries: TimelineEntry[]): Record<TimelineFilter, number> {
  const counts: Record<TimelineFilter, number> = { all: entries.length, calls: 0, texts: 0, bookings: 0, staff: 0 };
  for (const entry of entries) if (entry.category !== 'lead') counts[entry.category] += 1;
  return counts;
}

/** Entries for one chip and search text, oldest first so the tab reads as a story. */
export function filterTimeline(entries: TimelineEntry[], filter: TimelineFilter, query: string) {
  const search = query.trim().toLowerCase();
  return entries
    .filter((entry) => filter === 'all' || entry.category === filter)
    .filter((entry) => !search || `${entry.title} ${entry.detail ?? ''} ${entry.actor}`.toLowerCase().includes(search))
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}

/** Most recent thing that happened to the lead, for "Last updated". */
export function latestActivity(entries: TimelineEntry[]) {
  return entries.reduce<string | null>((latest, entry) => (!latest || entry.occurred_at > latest ? entry.occurred_at : latest), null);
}

/** 'm:ss' offset inside a call, for transcript bubbles. */
export function transcriptOffset(seconds: number | null) {
  return seconds === null ? null : callClock(seconds);
}

/** Names the dashboard gives a case when the caller's name is not known (see lib/crm.ts). */
const UNKNOWN_NAME = /^(unknown|inbound)\b/i;

/**
 * Label for the patient's side of a transcript: first name only (screen-share privacy),
 * or 'Caller' when the case has no real name (blank, 'Unknown', 'Inbound caller', a phone number).
 */
export function transcriptPatientLabel(fullName: string | null | undefined) {
  const name = (fullName ?? '').trim();
  const first = name.split(/\s+/)[0] ?? '';
  if (!first || UNKNOWN_NAME.test(name) || /\d/.test(first)) return 'Caller';
  return first;
}

export type OutreachState = { stage: LeadStage; paused: boolean; calledIn: boolean };

/**
 * One line on where a live lead's automatic outreach stands. A lead that came from an
 * inbound call (calledIn) had no outbound outreach to run. Counts are listed separately,
 * from the calls and texts the tabs show, so this line never disagrees with them.
 */
export function outreachHeadline({ stage, paused, calledIn }: OutreachState) {
  const origin = calledIn ? 'Called in' : 'Outreach complete';
  if (stage === 'booked') return `${origin} · booked`;
  if (stage === 'closed') return `${origin} · closed`;
  if (stage === 'attention') return calledIn ? 'Called in · needs staff follow-up' : 'Outreach stopped · needs staff follow-up';
  if (calledIn) return 'Called in · no outbound outreach';
  return paused ? 'Outreach paused' : 'Outreach in progress';
}

/** Last line the backend adds to a cut transcript (app/services/call_transcript.py TRUNCATED_MARKER): a note, not speech. */
export const TRUNCATED_MARKER = '[transcript truncated]';
export const isTruncatedMarker = (message: { text: string }): boolean => message.text.trim() === TRUNCATED_MARKER;

// ---- Cadence tab text counters ----

export type TextCounts = { sent: number; failed: number; notSent: number; sending: number; received: number; lastContactAt: string | null };

/** Texts by result. Only delivered texts count as sent (failed / skipped / recorded texts never reached them). */
export function textCounts(messages: Pick<LeadMessage, 'direction' | 'delivery_status' | 'occurred_at'>[]): TextCounts {
  const counts: TextCounts = { sent: 0, failed: 0, notSent: 0, sending: 0, received: 0, lastContactAt: null };
  for (const message of messages) {
    const status = message.delivery_status;
    if (status === 'received') counts.received++;
    else if (status === 'failed') counts.failed++;
    else if (status === 'not_sent') counts.notSent++;
    else if (status === 'sending') counts.sending++;
    else counts.sent++;
    if (status === 'received' || status === 'delivered') counts.lastContactAt = latestTime([counts.lastContactAt, message.occurred_at]);
  }
  return counts;
}

/** '2 sent · 1 failed', '1 failed', 'None sent' ... (+ texts from them). Never '0 sent' next to a failure. */
export function textsLine(counts: TextCounts): string {
  const parts = [
    counts.sent ? `${counts.sent} sent` : '',
    counts.failed ? `${counts.failed} failed` : '',
    counts.notSent ? `${counts.notSent} not sent` : '',
    counts.sending ? `${counts.sending} sending` : '',
  ].filter(Boolean);
  const out = parts.length ? parts.join(' · ') : 'None sent';
  return counts.received ? `${out} · ${counts.received} received` : out;
}

/** Newest valid ISO time, or null. */
export function latestTime(values: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestMs = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    const ms = value ? Date.parse(value) : Number.NaN;
    if (Number.isFinite(ms) && ms > bestMs) { best = value as string; bestMs = ms; }
  }
  return best;
}
