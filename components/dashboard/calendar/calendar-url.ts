// URL contract for the Appointments calendar.
// `/appointments?date=YYYY-MM-DD&appt=<uuid>&view=day|week|month|list`
// Paths are relative to the dashboard base: wrap them with the nav Link / useRouter.

export type CalendarView = 'day' | 'week' | 'month' | 'list';

export const CALENDAR_VIEWS: readonly CalendarView[] = ['day', 'week', 'month', 'list'];
export const CALENDAR_PATH = '/appointments';
/** Under this width the calendar opens on the agenda list and details use a bottom sheet. */
export const PHONE_MAX_WIDTH = 700;

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day in YYYY-MM-DD form (rejects 2026-13-40, 2026-02-30, garbage). */
export function isCalendarDate(value: string | null | undefined): value is string {
  const match = ISO_DAY.exec(value ?? '');
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isCalendarView(value: string | null): value is CalendarView {
  return CALENDAR_VIEWS.includes(value as CalendarView);
}

export function calendarHref(p: { date?: string; appt?: string; view?: CalendarView }): string {
  const params = new URLSearchParams();
  if (p.date && isCalendarDate(p.date)) params.set('date', p.date);
  if (p.appt) params.set('appt', p.appt);
  if (p.view && isCalendarView(p.view)) params.set('view', p.view);
  const query = params.toString();
  return query ? `${CALENDAR_PATH}?${query}` : CALENDAR_PATH;
}

/**
 * Reads the calendar state from the URL. An invalid or missing date gives `today`
 * (the caller passes today in clinic time). `view` is null when the URL does not name
 * one, so the page can pick the default for the screen width.
 */
export function parseCalendarParams(sp: URLSearchParams, today: string): { date: string; appt: string | null; view: CalendarView | null } {
  const date = sp.get('date');
  const view = sp.get('view');
  const appt = sp.get('appt')?.trim();
  return {
    date: isCalendarDate(date) ? date : today,
    appt: appt ? appt : null,
    view: isCalendarView(view) ? view : null,
  };
}

/** Default view when the URL names none: the agenda list on phones (< 700px), the day grid elsewhere. */
export function defaultCalendarView(isPhone: boolean): CalendarView {
  return isPhone ? 'list' : 'day';
}
