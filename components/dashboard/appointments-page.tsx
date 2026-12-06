'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from './nav';
import type { CalendarAppointment, Snapshot } from './dashboard-data';
import { AgendaList } from './calendar/AgendaList';
import { AppointmentDetails } from './calendar/AppointmentDetails';
import { ALL, CalendarFilters, CalendarToolbar, type FilterOption } from './calendar/CalendarToolbar';
import { DayGrid } from './calendar/DayGrid';
import { MonthGrid } from './calendar/MonthGrid';
import { WeekGrid } from './calendar/WeekGrid';
import { dayLabel, hoursText, UNASSIGNED } from './calendar/calendar-format';
import {
  AGENDA_DAYS, bookedHours, CLINIC_DAY_HOURS, clinicToday, hourRange, monthGridDays, shiftDay, shiftMonth, weekDays,
} from './calendar/calendar-layout.ts';
import { calendarHref, defaultCalendarView, isCalendarDate, parseCalendarParams, PHONE_MAX_WIDTH, type CalendarView } from './calendar/calendar-url.ts';
import './calendar/calendar.css';

// Read-only calendar of the visits the AI agents booked in Tebra. All state that
// matters (date, view, selected visit) lives in the URL, so links open the right
// visit, Back/Forward work, and the 60-second refresh never drops the selection.

const PHONE_QUERY = `(max-width: ${PHONE_MAX_WIDTH - 0.02}px)`;

function useIsPhone(): boolean {
  return useSyncExternalStore(
    (onChange) => { const media = window.matchMedia(PHONE_QUERY); media.addEventListener('change', onChange); return () => media.removeEventListener('change', onChange); },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

/** Today in clinic time, refreshed every minute so the page rolls over at LA midnight. */
function useClinicToday(): string {
  const [today, setToday] = useState(clinicToday);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(clinicToday()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return today;
}

const clinicianKey = (item: CalendarAppointment) =>
  item.clinician_id != null ? `id:${item.clinician_id}` : item.clinician_name ? `name:${item.clinician_name}` : 'unassigned';

function filterOptions(appointments: CalendarAppointment[]): { services: FilterOption[]; clinicians: FilterOption[] } {
  const services = new Map<string, string>();
  const clinicians = new Map<string, string>();
  for (const item of appointments) {
    if (item.service) services.set(item.service, item.service);
    clinicians.set(clinicianKey(item), item.clinician_name ?? UNASSIGNED);
  }
  const sorted = (map: Map<string, string>) => [...map].map(([value, label]) => ({ value, label })).sort((a, b) =>
    Number(a.value === 'unassigned') - Number(b.value === 'unassigned') || a.label.localeCompare(b.label));
  return { services: sorted(services), clinicians: sorted(clinicians) };
}

function periodDays(view: CalendarView, date: string): string[] {
  if (view === 'week') return weekDays(date);
  if (view === 'month') return monthGridDays(date).filter((day) => day.slice(0, 7) === date.slice(0, 7));
  if (view === 'list') return Array.from({ length: AGENDA_DAYS }, (_, index) => shiftDay(date, index));
  return [date];
}

function periodTitle(view: CalendarView, days: string[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (view === 'month') return dayLabel(first, { month: 'long', year: 'numeric' });
  if (view === 'day') return dayLabel(first, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return `${dayLabel(first, { month: 'short', day: 'numeric' })} – ${dayLabel(last, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function stepDate(view: CalendarView, date: string, direction: -1 | 1): string {
  if (view === 'month') return shiftMonth(date, direction);
  if (view === 'week') return shiftDay(date, direction * 7);
  if (view === 'list') return shiftDay(date, direction * AGENDA_DAYS);
  return shiftDay(date, direction);
}

/**
 * Inline note above the calendar: the period reaches back before the data window
 * (those visits are only in Tebra), or a linked ?appt is not in the loaded data.
 */
function calendarNotice({ days, windowStart, missingVisit }: { days: string[]; windowStart: string | undefined; missingVisit: boolean }): string | null {
  if (windowStart && days[0] < windowStart) {
    return `The calendar shows visits from ${dayLabel(windowStart, { month: 'short', day: 'numeric', year: 'numeric' })}. Older visits are in Tebra.`;
  }
  return missingVisit ? 'That visit is not in the calendar window.' : null;
}

export function AppointmentsPage({ snapshot, loading }: { snapshot: Snapshot; loading: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = useClinicToday();
  const isPhone = useIsPhone();
  const [service, setService] = useState(ALL);
  const [clinician, setClinician] = useState(ALL);

  const appointments = snapshot.appointments;
  const byId = useMemo(() => new Map(appointments.map((item) => [item.id, item])), [appointments]);
  const options = useMemo(() => filterOptions(appointments), [appointments]);
  const clinicNames = useMemo(() => new Set(snapshot.clinics.map((clinic) => clinic.name)), [snapshot.clinics]);

  const params = parseCalendarParams(new URLSearchParams(searchParams.toString()), today);
  const selected = params.appt ? byId.get(params.appt) ?? null : null;
  // ?appt without ?date opens on the visit's own day.
  const date = !isCalendarDate(searchParams.get('date')) && selected ? selected.date : params.date;
  const view = params.view ?? defaultCalendarView(isPhone);
  const days = periodDays(view, date);

  // Controls rewrite the URL in place; links from other pages push a new entry.
  function navigate(next: { date?: string; appt?: string | null; view?: CalendarView }) {
    router.replace(calendarHref({
      date: next.date ?? date,
      appt: (next.appt === undefined ? params.appt : next.appt) ?? undefined,
      view: next.view ?? params.view ?? undefined,
    }), { scroll: false });
  }
  // Opening a visit outside the shown period moves the calendar to its day (e.g. 'Moved to Dec 9' from Dec 8).
  const select = (id: string) => {
    const target = byId.get(id)?.date;
    navigate({ appt: id, date: target && (target < days[0] || target > days[days.length - 1]) ? target : undefined });
  };
  const closeDetails = () => navigate({ appt: null });

  // Bring a linked or newly chosen visit into view once it is on screen.
  // Keyed on the id, not the object, so the 60-second refresh does not scroll the page again.
  const selectedId = selected?.id ?? null;
  useEffect(() => {
    if (!selectedId || loading) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`.appointments-workspace [data-appointment-id="${CSS.escape(selectedId)}"]`);
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId, loading, view, date]);

  const matching = appointments.filter((item) => (service === ALL || item.service === service) && (clinician === ALL || clinicianKey(item) === clinician));
  const inPeriod = matching.filter((item) => item.date >= days[0] && item.date <= days[days.length - 1]);
  const scheduledCount = inPeriod.filter((item) => item.status === 'scheduled').length;
  const booked = bookedHours(inPeriod);
  const clinicHours = Math.max(snapshot.clinics.length, 1) * CLINIC_DAY_HOURS * days.length;
  const bookedPercent = clinicHours ? Math.min(100, Math.round(booked / clinicHours * 100)) : 0;
  const range = hourRange(inPeriod);
  const showSheet = Boolean(selected) && isPhone;
  const notice = calendarNotice({ days, windowStart: snapshot.appointments_from, missingVisit: Boolean(params.appt && !selected && !loading) });
  const resetFilters = () => { setService(ALL); setClinician(ALL); };

  let body;
  if (loading && !appointments.length) body = <div className="schedule-loading" role="status">Loading appointments…</div>;
  else if (view === 'list') body = <AgendaList start={date} today={today} items={matching} selectedId={selectedId} onSelect={select} byId={byId} />;
  else if (view === 'month') body = <MonthGrid anchor={date} today={today} items={matching} selectedId={selectedId} onSelect={select} onOpenDay={(day) => navigate({ date: day, view: 'day' })} />;
  else if (view === 'week') body = <WeekGrid days={days} today={today} items={inPeriod} range={range} selectedId={selectedId} onSelect={select} byId={byId} />;
  else body = <DayGrid clinics={snapshot.clinics} items={inPeriod} range={range} selectedId={selectedId} onSelect={select} byId={byId} />;

  return (
    <div className="appointments-workspace">
      <div className="page-heading">
        <div>
          <h1>Appointments</h1>
          <p>Visits the AI agents booked in Tebra. <span className="cal-live-tag"><i aria-hidden="true" />Live data</span></p>
        </div>
      </div>
      <div className="schedule-tabs" role="tablist" aria-label="Appointment display">
        {(['calendar', 'list'] as const).map((mode) => {
          const active = mode === 'list' ? view === 'list' : view !== 'list';
          return <button type="button" role="tab" aria-selected={active} key={mode} className={active ? 'active' : ''} onClick={() => { if (!active) navigate({ view: mode === 'list' ? 'list' : 'day' }); }}>{mode === 'list' ? 'List' : 'Calendar'}</button>;
        })}
      </div>
      <CalendarFilters service={service} services={options.services} clinician={clinician} clinicians={options.clinicians} onService={setService} onClinician={setClinician} onReset={resetFilters} />
      {notice && <p className="cal-inline-note" role="status">{notice}</p>}
      <div className={`schedule-layout${selected && !isPhone ? ' with-details' : ''}`}>
        <section className="schedule-panel" aria-label="Appointment calendar">
          <CalendarToolbar
            view={view}
            date={date}
            isToday={view === 'day' && date === today}
            periodTitle={periodTitle(view, days)}
            onToday={() => navigate({ date: today, appt: null })}
            onStep={(direction) => navigate({ date: stepDate(view, date, direction) })}
            onDate={(day) => navigate({ date: day })}
            onView={(next) => navigate({ view: next })}
          />
          <div className="schedule-occupancy">
            <strong>{scheduledCount} {scheduledCount === 1 ? 'visit' : 'visits'}</strong>
            <span title={`${CLINIC_DAY_HOURS} clinic hours per clinic per day`}>{hoursText(booked)} booked hours · {hoursText(Math.max(clinicHours - booked, 0))} open hours</span>
            <meter min={0} max={100} value={bookedPercent} aria-label="Clinic hours booked" />
            <small>{bookedPercent}% booked</small>
          </div>
          {body}
          <footer className="schedule-legend">
            <span><i className="cal-key is-scheduled" /> Scheduled</span>
            <span><i className="cal-key is-rescheduled" /> Rescheduled (old slot)</span>
            <span><i className="cal-key is-cancelled" /> Cancelled</span>
            <small>Read-only. Make changes in Tebra.</small>
          </footer>
        </section>
        {selected && <AppointmentDetails key={selected.id} item={selected} byId={byId} clinicNames={clinicNames} sheet={showSheet} onClose={closeDetails} onSelect={select} />}
      </div>
    </div>
  );
}
