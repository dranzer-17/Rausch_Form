// Pure layout maths for the Appointments calendar: clinic-time days, overlap lanes,
// block geometry and the agenda grouping. No React and no DOM, so node:test can
// run it directly (`node --experimental-strip-types --test tests/dashboard`).

export const CLINIC_TIME_ZONE = 'America/Los_Angeles';
export const MINUTES_PER_DAY = 24 * 60;
/** Lanes drawn side by side in one column before the rest fold into '+N more'. */
export const MAX_LANES = 2;
/** Shortest block drawn, so a very short visit still shows its name. */
export const MIN_BLOCK_MINUTES = 20;
/** Agenda window: today plus the next 13 days. */
export const AGENDA_DAYS = 14;
/** Opening hours used for the "open hours" figure until real clinic hours exist. */
export const CLINIC_DAY_HOURS = 8;

export type LayoutStatus = 'scheduled' | 'rescheduled' | 'cancelled';

/** The fields the layout needs; CalendarAppointment satisfies it. */
export type Placeable = {
  id: string;
  date: string;
  start_utc: string;
  duration_minutes: number;
  status: LayoutStatus;
};

// ---- Clinic-time days ----

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CLINIC_TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

function clinicParts(instant: Date) {
  const parts = Object.fromEntries(partsFormatter.formatToParts(instant).map((part) => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Today's date in clinic time (America/Los_Angeles), whatever the browser's zone. */
export function clinicToday(now: Date = new Date()): string {
  return clinicParts(now).day;
}

/** Minutes after clinic-time midnight at which the instant falls (DST safe). */
export function clinicMinutes(iso: string): number {
  const instant = new Date(iso);
  return Number.isNaN(instant.valueOf()) ? 0 : clinicParts(instant).minutes;
}

export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(day: string, months: number): string {
  const date = new Date(`${day.slice(0, 7)}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

/** Monday of the week that holds `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return shiftDay(day, -((weekday + 6) % 7));
}

export function weekDays(day: string): string[] {
  const first = weekStart(day);
  return Array.from({ length: 7 }, (_, index) => shiftDay(first, index));
}

/** Six Monday-first weeks covering the month of `day`. */
export function monthGridDays(day: string): string[] {
  const first = weekStart(`${day.slice(0, 7)}-01`);
  return Array.from({ length: 42 }, (_, index) => shiftDay(first, index));
}

// ---- Overlap lanes ----

const STATUS_RANK: Record<LayoutStatus, number> = { scheduled: 0, rescheduled: 1, cancelled: 2 };

export type Span = { startMinutes: number; endMinutes: number };

export function spanOf(item: Placeable): Span {
  const startMinutes = clinicMinutes(item.start_utc);
  return { startMinutes, endMinutes: startMinutes + Math.max(item.duration_minutes, 1) };
}

export type PlacedVisit<T> = { item: T; lane: number; lanes: number } & Span;
export type OverflowGroup<T> = { startMinutes: number; items: T[] };
export type LaneLayout<T> = { placed: PlacedVisit<T>[]; overflow: OverflowGroup<T>[] };

/**
 * Lays visits of one column side by side. Visits that overlap (directly or through a
 * chain) form a cluster; each gets the first free lane. At most `maxLanes` lanes are
 * drawn; the rest of a cluster is returned as one overflow group ('+N more') so no
 * visit is hidden without a way to reach it. Live visits win lanes before rescheduled
 * and cancelled ones.
 */
export function layoutLanes<T extends Placeable>(items: readonly T[], maxLanes: number = MAX_LANES): LaneLayout<T> {
  const sorted = items.map((item) => ({ item, ...spanOf(item) })).sort((a, b) =>
    a.startMinutes - b.startMinutes
    || STATUS_RANK[a.item.status] - STATUS_RANK[b.item.status]
    || b.endMinutes - a.endMinutes
    || a.item.id.localeCompare(b.item.id));

  const placed: PlacedVisit<T>[] = [];
  const overflow: OverflowGroup<T>[] = [];
  let cluster: Array<{ item: T; lane: number } & Span> = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const visible = cluster.filter((entry) => entry.lane < maxLanes);
    const hidden = cluster.filter((entry) => entry.lane >= maxLanes);
    const lanes = Math.min(laneEnds.length, maxLanes);
    for (const entry of visible) placed.push({ ...entry, lanes });
    if (hidden.length) overflow.push({ startMinutes: hidden[0].startMinutes, items: hidden.map((entry) => entry.item) });
    cluster = []; laneEnds = []; clusterEnd = -1;
  };

  for (const entry of sorted) {
    if (entry.startMinutes >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= entry.startMinutes);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(entry.endMinutes); } else laneEnds[lane] = entry.endMinutes;
    cluster.push({ ...entry, lane });
    clusterEnd = Math.max(clusterEnd, entry.endMinutes);
  }
  flush();
  return { placed, overflow };
}

// ---- Block geometry ----

export type HourRange = { startHour: number; endHour: number };

/** Hours shown in the time grid: 7 AM to 6 PM, widened to fit every visit. */
export function hourRange(items: readonly Placeable[], fallback: HourRange = { startHour: 7, endHour: 18 }): HourRange {
  let { startHour, endHour } = fallback;
  for (const item of items) {
    const span = spanOf(item);
    startHour = Math.min(startHour, Math.floor(span.startMinutes / 60));
    endHour = Math.max(endHour, Math.min(24, Math.ceil(span.endMinutes / 60)));
  }
  return { startHour, endHour };
}

/**
 * Pixel box of a visit in a time column: top from its start, height from its real
 * length (45-min follow-ups are shorter than 60-min evaluations). Clipped to the grid.
 */
export function blockGeometry(span: Span, range: HourRange, hourHeight: number): { top: number; height: number } {
  const gridStart = range.startHour * 60;
  const gridEnd = range.endHour * 60;
  const start = Math.max(span.startMinutes, gridStart);
  const end = Math.min(Math.max(span.endMinutes, span.startMinutes + MIN_BLOCK_MINUTES), gridEnd);
  const pixelsPerMinute = hourHeight / 60;
  return { top: (start - gridStart) * pixelsPerMinute, height: Math.max(end - start, 0) * pixelsPerMinute };
}

// ---- Agenda and hours ----

export type AgendaDay<T> = { date: string; items: T[] };

/** Visits from `today` through the next `days - 1` days, grouped by day, earliest first. */
export function groupAgenda<T extends Placeable>(items: readonly T[], today: string, days: number = AGENDA_DAYS): AgendaDay<T>[] {
  const last = shiftDay(today, days - 1);
  const byDay = new Map<string, T[]>();
  for (const item of items) {
    if (item.date < today || item.date > last) continue;
    byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayItems]) => ({ date, items: dayItems.sort((a, b) => Date.parse(a.start_utc) - Date.parse(b.start_utc)) }));
}

/** Hours taken by live visits; rescheduled-away and cancelled slots do not count. */
export function bookedHours(items: readonly Placeable[]): number {
  const minutes = items.filter((item) => item.status === 'scheduled').reduce((sum, item) => sum + item.duration_minutes, 0);
  return Math.round(minutes / 60 * 10) / 10;
}

/** How many visits have each status, e.g. for a day header "3 visits · 1 cancelled". */
export function statusCounts(items: readonly Pick<Placeable, 'status'>[]): Record<LayoutStatus, number> {
  const counts: Record<LayoutStatus, number> = { scheduled: 0, rescheduled: 0, cancelled: 0 };
  for (const item of items) counts[item.status] += 1;
  return counts;
}

// ---- Locations ----

/**
 * The location names of visits that match no active clinic, in first-seen order.
 * `placeholder` (the generic 'Other location') is skipped: it carries no real name.
 */
export function unmatchedLocations(locations: readonly string[], clinicNames: ReadonlySet<string>, placeholder: string): string[] {
  const names = new Set<string>();
  for (const raw of locations) {
    const name = raw.trim();
    if (name && name !== placeholder && !clinicNames.has(name)) names.add(name);
  }
  return [...names];
}
