import type { AppointmentStatus, CalendarAppointment } from '../dashboard-data';
import { CLINIC_TIME_ZONE } from './calendar-layout.ts';

// Display strings shared by the calendar views. All times are clinic time (PT).

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
};

export const UNASSIGNED = 'Unassigned';

const clockFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: CLINIC_TIME_ZONE });

export function clock(iso: string): string {
  const instant = new Date(iso);
  return Number.isNaN(instant.valueOf()) ? '' : clockFormat.format(instant);
}

export function timeRange(item: Pick<CalendarAppointment, 'start_utc' | 'end_utc'>): string {
  return `${clock(item.start_utc)} – ${clock(item.end_utc)}`;
}

/** Formats a YYYY-MM-DD clinic day without shifting it through the browser zone. */
export function dayLabel(day: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}

export function hourLabel(hour: number): string {
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${hour < 12 || hour === 24 ? 'AM' : 'PM'}`;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || '?';
}

export function clinicianLabel(item: Pick<CalendarAppointment, 'clinician_name'>): string {
  return item.clinician_name ?? UNASSIGNED;
}

/** "Evaluation 60 min" */
export function visitSummary(item: Pick<CalendarAppointment, 'visit_label' | 'duration_minutes'>): string {
  return `${item.visit_label} ${item.duration_minutes} min`;
}

/** "Moved to Dec 9, 2:00 PM" for an old slot, using the visit it was moved to. */
export function movedToLabel(item: CalendarAppointment, byId: ReadonlyMap<string, CalendarAppointment>): string | null {
  if (item.status !== 'rescheduled') return null;
  const next = item.rescheduled_to_id ? byId.get(item.rescheduled_to_id) : undefined;
  if (!next) return 'Moved to a new time';
  const sameDay = next.date === item.date;
  return `Moved to ${sameDay ? '' : dayLabel(next.date, { month: 'short', day: 'numeric' }) + ', '}${clock(next.start_utc)}`;
}

/** Hours with at most one decimal: 7.5, 8. */
export function hoursText(hours: number): string {
  return String(Math.round(hours * 10) / 10);
}
