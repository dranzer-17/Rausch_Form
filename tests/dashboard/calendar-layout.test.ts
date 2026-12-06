// Run: node --experimental-strip-types --test tests/dashboard/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blockGeometry, bookedHours, clinicMinutes, clinicToday, groupAgenda, hourRange, layoutLanes,
  monthGridDays, shiftDay, shiftMonth, spanOf, statusCounts, unmatchedLocations, weekStart, type Placeable,
} from '../../components/dashboard/calendar/calendar-layout.ts';
import { calendarHref, defaultCalendarView, isCalendarDate, parseCalendarParams } from '../../components/dashboard/calendar/calendar-url.ts';

// Dec 7 2026 is PST (UTC-8): 09:00 PT = 17:00Z.
function visit(id: string, startUtc: string, minutes = 60, status: Placeable['status'] = 'scheduled'): Placeable {
  return { id, date: clinicToday(new Date(startUtc)), start_utc: startUtc, duration_minutes: minutes, status };
}

test('clinicToday uses LA time, not UTC or the browser zone', () => {
  // 03:30 UTC on Dec 8 is still Dec 7 in LA.
  assert.equal(clinicToday(new Date('2026-12-08T03:30:00Z')), '2026-12-07');
  assert.equal(clinicToday(new Date('2026-12-08T08:30:00Z')), '2026-12-08');
});

test('clinicToday and clinicMinutes across the DST boundaries', () => {
  // Spring forward 2026-03-08 02:00 PST -> 03:00 PDT.
  assert.equal(clinicToday(new Date('2026-03-08T07:59:00Z')), '2026-03-07');
  assert.equal(clinicToday(new Date('2026-03-08T08:00:00Z')), '2026-03-08');
  assert.equal(clinicMinutes('2026-03-09T16:00:00Z'), 9 * 60); // 09:00 PDT (UTC-7)
  assert.equal(clinicMinutes('2026-03-06T17:00:00Z'), 9 * 60); // 09:00 PST (UTC-8)
  // Fall back 2026-11-01: the same 9 AM wall time is a different UTC hour on each side.
  assert.equal(clinicMinutes('2026-10-31T16:00:00Z'), 9 * 60);
  assert.equal(clinicMinutes('2026-11-02T17:00:00Z'), 9 * 60);
  assert.equal(clinicToday(new Date('2026-11-01T07:30:00Z')), '2026-11-01');
});

test('day helpers', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2026-03-08', -1), '2026-03-07');
  assert.equal(weekStart('2026-12-06'), '2026-11-30'); // Sunday -> Monday before
  assert.equal(weekStart('2026-12-07'), '2026-12-07'); // Monday
  assert.equal(shiftMonth('2026-01-31', 1), '2026-02-01');
  const grid = monthGridDays('2026-12-15');
  assert.equal(grid.length, 42);
  assert.equal(grid[0], '2026-11-30');
  assert.ok(grid.includes('2026-12-31'));
});

test('layoutLanes: two overlapping visits sit side by side', () => {
  const { placed, overflow } = layoutLanes([visit('a', '2026-12-07T15:00:00Z'), visit('b', '2026-12-07T15:00:00Z')]);
  assert.equal(overflow.length, 0);
  assert.deepEqual(placed.map((p) => [p.item.id, p.lane, p.lanes]), [['a', 0, 2], ['b', 1, 2]]);
});

test('layoutLanes: 3+ overlapping visits fold into +N more', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => visit(id, '2026-12-07T15:00:00Z'));
  const { placed, overflow } = layoutLanes(items);
  assert.equal(placed.length, 2);
  assert.equal(overflow.length, 1);
  assert.deepEqual(overflow[0].items.map((i) => i.id), ['c', 'd']);
  assert.equal(overflow[0].startMinutes, 7 * 60);
  // Nothing is lost.
  assert.equal(placed.length + overflow[0].items.length, items.length);
});

test('layoutLanes: back-to-back visits reuse a lane and keep full width', () => {
  const { placed } = layoutLanes([visit('a', '2026-12-07T17:00:00Z', 60), visit('b', '2026-12-07T18:00:00Z', 45)]);
  assert.deepEqual(placed.map((p) => [p.lane, p.lanes]), [[0, 1], [0, 1]]);
});

test('layoutLanes: a chain of overlaps forms one cluster', () => {
  // a 9:00-10:00, b 9:30-10:30, c 10:00-11:00: c reuses lane 0 after a ends.
  const { placed } = layoutLanes([
    visit('a', '2026-12-07T17:00:00Z'), visit('b', '2026-12-07T17:30:00Z'), visit('c', '2026-12-07T18:00:00Z'),
  ]);
  assert.deepEqual(placed.map((p) => [p.item.id, p.lane, p.lanes]), [['a', 0, 2], ['b', 1, 2], ['c', 0, 2]]);
});

test('layoutLanes: live visits win lanes over cancelled and rescheduled ones', () => {
  const { placed, overflow } = layoutLanes([
    visit('x', '2026-12-07T15:00:00Z', 60, 'cancelled'),
    visit('y', '2026-12-07T15:00:00Z', 60, 'rescheduled'),
    visit('z', '2026-12-07T15:00:00Z', 60, 'scheduled'),
  ]);
  assert.deepEqual(placed.map((p) => p.item.id), ['z', 'y']);
  assert.deepEqual(overflow[0].items.map((i) => i.id), ['x']);
});

test('blockGeometry places by start and real length', () => {
  const range = { startHour: 7, endHour: 18 };
  const evaluation = blockGeometry(spanOf(visit('e', '2026-12-07T17:00:00Z', 60)), range, 56);
  assert.deepEqual(evaluation, { top: 2 * 56, height: 56 });
  const followUp = blockGeometry(spanOf(visit('f', '2026-12-07T17:30:00Z', 45)), range, 100);
  assert.equal(followUp.top, 2.5 * 100);
  assert.equal(followUp.height, 75);
  // A visit ending after the grid is clipped, never drawn past the bottom.
  const late = blockGeometry({ startMinutes: 17 * 60 + 30, endMinutes: 18 * 60 + 30 }, range, 60);
  assert.equal(late.top + late.height, 11 * 60);
});

test('hourRange widens to fit early and late visits', () => {
  assert.deepEqual(hourRange([]), { startHour: 7, endHour: 18 });
  assert.deepEqual(hourRange([visit('a', '2026-12-07T14:30:00Z'), visit('b', '2026-12-08T03:00:00Z', 45)]), { startHour: 6, endHour: 20 });
});

test('groupAgenda: 14 days from today, grouped and sorted', () => {
  const items = [
    visit('past', '2026-12-06T18:00:00Z'),
    visit('t2', '2026-12-07T20:00:00Z'),
    visit('t1', '2026-12-07T17:00:00Z'),
    visit('d13', '2026-12-20T17:00:00Z'),
    visit('d14', '2026-12-21T17:00:00Z'),
  ];
  const days = groupAgenda(items, '2026-12-07');
  assert.deepEqual(days.map((d) => d.date), ['2026-12-07', '2026-12-20']);
  assert.deepEqual(days[0].items.map((i) => i.id), ['t1', 't2']);
});

test('bookedHours counts only scheduled visits', () => {
  assert.equal(bookedHours([
    visit('a', '2026-12-07T17:00:00Z', 60), visit('b', '2026-12-07T18:00:00Z', 45),
    visit('c', '2026-12-07T19:00:00Z', 60, 'cancelled'), visit('d', '2026-12-07T20:00:00Z', 60, 'rescheduled'),
  ]), 1.8);
});

test('calendar URL: parse and build', () => {
  const today = '2026-12-07';
  assert.deepEqual(parseCalendarParams(new URLSearchParams('date=2026-13-40&appt=x'), today), { date: today, appt: 'x', view: null });
  assert.deepEqual(parseCalendarParams(new URLSearchParams('date=2026-02-30'), today).date, today);
  assert.deepEqual(parseCalendarParams(new URLSearchParams('date=2026-12-09&view=week'), today), { date: '2026-12-09', appt: null, view: 'week' });
  assert.equal(parseCalendarParams(new URLSearchParams('view=agenda'), today).view, null);
  assert.equal(isCalendarDate('garbage'), false);
  assert.equal(calendarHref({ date: '2026-12-09', appt: 'abc' }), '/appointments?date=2026-12-09&appt=abc');
  assert.equal(calendarHref({ date: 'bad', view: 'list' }), '/appointments?view=list');
  assert.equal(calendarHref({}), '/appointments');
  assert.equal(defaultCalendarView(true), 'list');
  assert.equal(defaultCalendarView(false), 'day');
});

test('statusCounts counts live, moved and cancelled visits apart', () => {
  const items = [
    visit('a', '2026-12-07T17:00:00Z'),
    visit('b', '2026-12-07T18:00:00Z', 60, 'cancelled'),
    visit('c', '2026-12-07T19:00:00Z', 45, 'rescheduled'),
    visit('d', '2026-12-07T20:00:00Z'),
  ];
  assert.deepEqual(statusCounts(items), { scheduled: 2, rescheduled: 1, cancelled: 1 });
  assert.deepEqual(statusCounts([]), { scheduled: 0, rescheduled: 0, cancelled: 0 });
});

test('unmatchedLocations keeps raw names, drops clinics, blanks and the placeholder', () => {
  const clinics = new Set(['Laguna Niguel', 'Dana Point']);
  assert.deepEqual(
    unmatchedLocations(['Irvine', 'Laguna Niguel', 'Other location', '  ', ' Irvine ', 'Tustin'], clinics, 'Other location'),
    ['Irvine', 'Tustin'],
  );
  assert.deepEqual(unmatchedLocations(['Other location'], clinics, 'Other location'), []);
});
