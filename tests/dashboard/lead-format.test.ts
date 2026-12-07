// Run: node --experimental-strip-types --test tests/dashboard/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CalendarAppointment, TimelineEntry } from '../../components/dashboard/dashboard-data.ts';
import {
  beforeCalendarWindow, callBanner, callClock, callLength, outreachHeadline, clinicDaysBetween, filterTimeline, heroVisit, historyOrder, initialCallId, latestActivity, OUTCOME_TONE,
  rescheduleNote, timelineCounts, visitKicker, visitShortLabel, visitTimeRange,
} from '../../components/dashboard/lead/lead-format.ts';
import { leadSource, leadTypeLabel, sourceLabel, timezoneLabel, visitTypeLabel } from '../../components/dashboard/display.ts';

function visit(id: string, startUtc: string, patch: Partial<CalendarAppointment> = {}): CalendarAppointment {
  return {
    id, tebra_appointment_id: null, lead_id: null, case_href: null, patient_name: 'Sample', date: startUtc.slice(0, 10),
    start_utc: startUtc, end_utc: new Date(Date.parse(startUtc) + 3_600_000).toISOString(), duration_minutes: 60,
    clinic: 'Laguna Niguel', clinician_id: null, clinician_name: 'Jordan Lee', visit_type: 'evaluation', visit_label: 'Evaluation',
    service: 'Physical Therapy', status: 'scheduled', rescheduled_from_id: null, rescheduled_to_id: null,
    booked_at: null, booked_by: null, booking_call_href: null, ...patch,
  };
}

function entry(id: string, category: TimelineEntry['category'], at: string, title = id): TimelineEntry {
  return { id, category, occurred_at: at, title, detail: null, actor: 'Outbound AI agent', tone: 'default', link: null };
}

test('visit time range collapses the shared AM/PM and keeps it across noon', () => {
  // Dec 7 2026 is PST (UTC-8).
  assert.equal(visitTimeRange('2026-12-07T15:00:00Z', '2026-12-07T16:00:00Z'), '7:00 – 8:00 AM PT');
  assert.equal(visitTimeRange('2026-12-07T19:30:00Z', '2026-12-07T20:15:00Z'), '11:30 AM – 12:15 PM PT');
  assert.equal(visitTimeRange('garbage', '2026-12-07T16:00:00Z'), '—');
  assert.equal(visitShortLabel('2026-11-03T15:00:00Z'), 'Nov 3, 7:00 AM PT');
});

test('visit kicker says upcoming, today, past or cancelled in clinic days', () => {
  const now = new Date('2026-12-07T18:00:00Z'); // Dec 7, 10:00 AM PT
  assert.equal(visitKicker({ date: '2026-12-09', start_utc: '2026-12-09T17:00:00Z', status: 'scheduled' }, now), 'Upcoming · in 2 days');
  assert.equal(visitKicker({ date: '2026-12-08', start_utc: '2026-12-08T17:00:00Z', status: 'scheduled' }, now), 'Upcoming · tomorrow');
  assert.equal(visitKicker({ date: '2026-12-07', start_utc: '2026-12-08T01:00:00Z', status: 'scheduled' }, now), 'Upcoming · today');
  assert.equal(visitKicker({ date: '2026-12-02', start_utc: '2026-12-02T17:00:00Z', status: 'scheduled' }, now), 'Last visit · 5 days ago');
  assert.equal(visitKicker({ date: '2026-12-09', start_utc: '2026-12-09T17:00:00Z', status: 'cancelled' }, now), 'Cancelled visit');
  // 11 PM PT on Dec 7 is already Dec 8 in UTC, but it is still "today" for the clinic.
  assert.equal(clinicDaysBetween('2026-12-07', '2026-12-07'), 0);
});

test('hero visit follows next_visit_id and is null without one', () => {
  const list = [visit('c', '2026-11-03T15:00:00Z'), visit('a', '2026-11-02T15:00:00Z')];
  assert.equal(heroVisit(list, 'c')?.id, 'c');
  assert.equal(heroVisit(list, null), null);
  assert.equal(heroVisit(list, 'missing'), null);
});

test('history is newest first and a reschedule chain on one slot reads C, B, A', () => {
  const a = visit('a', '2026-11-02T15:00:00Z', { status: 'rescheduled', booked_at: '2026-10-30T18:49:00Z' });
  const b = visit('b', '2026-11-03T15:00:00Z', { status: 'rescheduled', booked_at: '2026-10-30T18:51:00Z' });
  const c = visit('c', '2026-11-03T15:00:00Z', { booked_at: '2026-10-30T18:52:00Z' });
  assert.deepEqual(historyOrder([a, b, c]).map((item) => item.id), ['c', 'b', 'a']);
});

test('reschedule note names the new time, or the clinician when only the clinician changed', () => {
  const oldSlot = visit('a', '2026-11-02T15:00:00Z', { clinician_name: 'Bailey A' });
  const sameTime = visit('b', '2026-11-03T15:00:00Z', { clinician_name: 'Bailey A' });
  const newClinician = visit('c', '2026-11-03T15:00:00Z', { clinician_name: 'Byron S' });
  assert.equal(rescheduleNote(sameTime, oldSlot, 'from'), 'Moved from Nov 2, 7:00 AM PT');
  assert.equal(rescheduleNote(oldSlot, sameTime, 'to'), 'Moved to Nov 3, 7:00 AM PT');
  assert.equal(rescheduleNote(newClinician, sameTime, 'from'), 'Same time, clinician changed from Bailey A');
  assert.equal(rescheduleNote(sameTime, undefined, 'to'), 'Moved to a new booking');
});

test('call length shows a dash when unknown', () => {
  assert.equal(callClock(213), '3:33');
  assert.equal(callClock(null), '—');
  assert.equal(callClock(-5), '—');
  assert.equal(callLength(213), '3 min 33 sec');
  assert.equal(callLength(28), '28 sec');
  assert.equal(callLength(null), null);
});

test('the URL call wins, then the booked call, then the newest', () => {
  const calls = [{ id: 'new', outcome: 'no_answer' as const }, { id: 'booked', outcome: 'booked' as const }, { id: 'old', outcome: 'answered' as const }];
  assert.equal(initialCallId(calls, 'old'), 'old');
  assert.equal(initialCallId(calls, 'not-a-call'), 'booked');
  assert.equal(initialCallId(calls, null), 'booked');
  assert.equal(initialCallId([{ id: 'only', outcome: 'no_answer' }], null), 'only');
  assert.equal(initialCallId([], null), null);
});

test('timeline chips count by kind and filter, search and sort oldest first', () => {
  const entries = [
    entry('booked', 'bookings', '2026-12-06T17:32:00Z', 'Visit booked'),
    entry('call', 'calls', '2026-12-06T17:28:00Z', 'AI call · No answer'),
    entry('lead', 'lead', '2026-12-06T17:26:00Z', 'Lead submitted'),
    entry('text', 'texts', '2026-12-06T17:33:00Z', 'Booking confirmation failed'),
  ];
  assert.deepEqual(timelineCounts(entries), { all: 4, calls: 1, texts: 1, bookings: 1, staff: 0 });
  assert.deepEqual(filterTimeline(entries, 'all', '').map((item) => item.id), ['lead', 'call', 'booked', 'text']);
  assert.deepEqual(filterTimeline(entries, 'calls', '').map((item) => item.id), ['call']);
  assert.deepEqual(filterTimeline(entries, 'all', 'CONFIRMATION').map((item) => item.id), ['text']);
  assert.deepEqual(filterTimeline(entries, 'staff', ''), []);
  assert.equal(latestActivity(entries), '2026-12-06T17:33:00Z');
  assert.equal(latestActivity([]), null);
});

test('display labels: source, campaign, time zone, visit and lead types', () => {
  assert.deepEqual(leadSource('inbound_call'), { label: 'Inbound call', campaign: null, referredBy: null });
  assert.deepEqual(leadSource('website_form'), { label: 'Website form', campaign: null, referredBy: null });
  assert.deepEqual(leadSource(null), { label: 'Website form', campaign: null, referredBy: null });
  assert.deepEqual(leadSource('Dashboard'), { label: 'Added by staff', campaign: null, referredBy: null });
  assert.deepEqual(leadSource('Dashboard · Dr. Smith'), { label: 'Added by staff', campaign: null, referredBy: 'Dr. Smith' });
  assert.deepEqual(leadSource('Test'), { label: 'Website form', campaign: 'Test', referredBy: null });
  assert.equal(sourceLabel('Google'), 'Website form');
  assert.equal(timezoneLabel('America/Los_Angeles'), 'Pacific Time (PT)');
  assert.equal(timezoneLabel(''), 'Not recorded');
  assert.equal(timezoneLabel('Europe/Berlin'), 'Europe Berlin');
  assert.equal(visitTypeLabel('evaluation'), 'Evaluation');
  assert.equal(visitTypeLabel('follow_up'), 'Follow up');
  assert.equal(leadTypeLabel('new_appointment'), 'New appointment');
  assert.equal(leadTypeLabel('Physical Therapy'), 'Physical Therapy');
  assert.equal(leadTypeLabel('some_route'), 'Some route');
});

test('beforeCalendarWindow: only visits before the calendar window lose their link', () => {
  assert.equal(beforeCalendarWindow({ date: '2026-08-07' }, '2026-08-08'), true);
  assert.equal(beforeCalendarWindow({ date: '2026-08-08' }, '2026-08-08'), false);
  assert.equal(beforeCalendarWindow({ date: '2026-12-10' }, '2026-08-08'), false);
  assert.equal(beforeCalendarWindow({ date: '2020-01-01' }, null), false);
  assert.equal(beforeCalendarWindow({ date: '2020-01-01' }, undefined), false);
});

test('callBanner and OUTCOME_TONE: each visit-changing outcome has its own banner and chip', () => {
  assert.deepEqual(callBanner({ outcome: 'booked' }), { title: 'Visit booked', tone: 'booked' });
  assert.deepEqual(callBanner({ outcome: 'rescheduled' }), { title: 'Visit rescheduled', tone: 'rescheduled' });
  assert.deepEqual(callBanner({ outcome: 'cancelled' }), { title: 'Visit cancelled', tone: 'cancelled' });
  assert.deepEqual(callBanner({ outcome: 'needs_staff' }), { title: 'Key facts', tone: null });
  assert.deepEqual(callBanner({ outcome: 'no_answer' }), { title: 'Key facts', tone: null });
  assert.equal(OUTCOME_TONE.rescheduled, 'warn');
  assert.equal(OUTCOME_TONE.cancelled, 'danger');
  assert.equal(OUTCOME_TONE.booked, 'ok');
});

test('outreachHeadline: read-only cadence line for live leads', () => {
  assert.equal(outreachHeadline({ stage: 'booked', paused: false, calledIn: false }), 'Outreach complete · booked');
  assert.equal(outreachHeadline({ stage: 'booked', paused: false, calledIn: true }), 'Called in · booked');
  assert.equal(outreachHeadline({ stage: 'closed', paused: false, calledIn: true }), 'Called in · closed');
  assert.equal(outreachHeadline({ stage: 'attention', paused: false, calledIn: false }), 'Outreach stopped · needs staff follow-up');
  assert.equal(outreachHeadline({ stage: 'attention', paused: false, calledIn: true }), 'Called in · needs staff follow-up');
  assert.equal(outreachHeadline({ stage: 'cadence', paused: true, calledIn: false }), 'Outreach paused');
  assert.equal(outreachHeadline({ stage: 'new', paused: false, calledIn: false }), 'Outreach in progress');
  assert.equal(outreachHeadline({ stage: 'new', paused: false, calledIn: true }), 'Called in · no outbound outreach');
});
