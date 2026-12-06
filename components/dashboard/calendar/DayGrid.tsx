'use client';

import type { CalendarAppointment, Clinic } from '../dashboard-data';
import { hoursText } from './calendar-format';
import { bookedHours, CLINIC_DAY_HOURS, unmatchedLocations, type HourRange } from './calendar-layout.ts';
import { TimeGrid, type TimeColumn } from './TimeGrid';

export const OTHER_LOCATION = 'Other location';
const DAY_HOUR_HEIGHT = 56;

type Props = {
  clinics: Clinic[];
  items: CalendarAppointment[];
  range: HourRange;
  selectedId: string | null;
  onSelect: (id: string) => void;
  byId: ReadonlyMap<string, CalendarAppointment>;
};

/** One column per clinic, every active clinic even when it has no visits that day. */
export function DayGrid({ clinics, items, range, selectedId, onSelect, byId }: Props) {
  const names = new Set(clinics.map((clinic) => clinic.name));
  const columns: TimeColumn[] = clinics.map((clinic) => clinicColumn(clinic.name, 'Rausch PT', items.filter((item) => item.clinic === clinic.name)));
  const elsewhere = items.filter((item) => !names.has(item.clinic));
  if (elsewhere.length) {
    // Name the unmatched locations (e.g. an old 'Irvine' booking) instead of hiding them behind 'Other location'.
    const raw = unmatchedLocations(elsewhere.map((item) => item.clinic), names, OTHER_LOCATION);
    columns.push(clinicColumn(OTHER_LOCATION, raw.length ? raw.join(', ') : 'Not matched to a clinic', elsewhere));
  }
  if (!columns.length) return <div className="schedule-empty"><strong>No clinics to show</strong><p>The clinic list has not loaded yet.</p></div>;
  return <TimeGrid columns={columns} range={range} hourHeight={DAY_HOUR_HEIGHT} selectedId={selectedId} onSelect={onSelect} byId={byId} compactBelowPx={44} className="is-day" />;
}

function clinicColumn(name: string, place: string, items: CalendarAppointment[]): TimeColumn {
  const visits = items.filter((item) => item.status === 'scheduled').length;
  return {
    key: name,
    title: name,
    subtitle: `${place} · ${visits} ${visits === 1 ? 'visit' : 'visits'}`,
    meta: `${hoursText(bookedHours(items))} / ${CLINIC_DAY_HOURS} h booked`,
    items,
  };
}
