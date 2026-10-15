import { clinicDateTimeValue } from './display.ts';

// Schedule columns: one per Rausch clinic (appointments are not tied to a clinician yet).
export const demoPractitioners = [
  { id: 'laguna-niguel', name: 'Laguna Niguel', location: 'Laguna Niguel', color: 'blue' },
  { id: 'dana-point', name: 'Dana Point', location: 'Dana Point', color: 'violet' },
  { id: 'mission-viejo', name: 'Mission Viejo', location: 'Mission Viejo', color: 'teal' },
  { id: 'fort-fitness', name: 'Fort Fitness - Laguna Hills', location: 'Fort Fitness - Laguna Hills', color: 'blue' },
] as const;
export const caseTitles = ['Knee', 'Shoulder', 'Hip', 'Lower back'] as const;
export const scheduleHours = Array.from({ length: 12 }, (_, index) => index + 7);
export type DemoAppointment = {
  id: string; lead_id: string; full_name: string; start_utc: string; location: string;
  practitioner_id: string; duration_minutes: number; case_title: string; state: string; type: string;
};

export function calendarDay(value: unknown = new Date().toISOString()) {
  return clinicDateTimeValue(value).slice(0, 10);
}
export function shiftCalendarDay(day: string, days: number) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function appointmentFromRecord(record: Record<string, unknown>, index = 0): DemoAppointment {
  const practitioner = demoPractitioners.find((item) => item.id === record.practitioner_id)
    ?? demoPractitioners.find((item) => item.location === record.location) ?? demoPractitioners[0];
  return { id: String(record.id), lead_id: String(record.lead_id), full_name: String(record.full_name ?? 'Patient'),
    start_utc: String(record.start_utc), location: practitioner.location, practitioner_id: practitioner.id,
    duration_minutes: Number(record.duration_minutes ?? 30), case_title: String(record.case_title ?? caseTitles[index % caseTitles.length]),
    state: String(record.state ?? 'scheduled'), type: String(record.type ?? 'Evaluation') };
}
export function appointmentMinutes(appointment: DemoAppointment) {
  const wall = clinicDateTimeValue(appointment.start_utc);
  return Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
}
export function appointmentConflicts(appointments: DemoAppointment[], candidate: DemoAppointment) {
  const start = Date.parse(candidate.start_utc);
  const end = start + candidate.duration_minutes * 60_000;
  return appointments.some((item) => item.id !== candidate.id && item.practitioner_id === candidate.practitioner_id
    && Date.parse(item.start_utc) < end && Date.parse(item.start_utc) + item.duration_minutes * 60_000 > start);
}
