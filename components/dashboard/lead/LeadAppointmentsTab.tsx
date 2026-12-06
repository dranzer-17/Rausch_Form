'use client';

import { useEffect, useState } from 'react';
import Link from '../nav';
import { calendarHref } from '../calendar/calendar-url';
import type { CalendarAppointment, LeadDetail } from '../dashboard-data';
import { timezoneLabel } from '../display';
import { Alert, CalendarIcon, Empty, Panel } from '../ui';
import { beforeCalendarWindow, heroVisit, historyOrder, rescheduleNote, STATUS_LABEL, visitDayLabel, visitKicker, visitShortLabel, visitTimeRange } from './lead-format';
import './lead.css';

const visitHref = (visit: CalendarAppointment) => calendarHref({ date: visit.date, appt: visit.id });
const clinicianOf = (visit: CalendarAppointment) => visit.clinician_name ?? 'Unassigned';

function StatusBadge({ visit }: { visit: CalendarAppointment }) {
  return <span className={`visit-status ${visit.status}`}><i aria-hidden="true" />{STATUS_LABEL[visit.status]}</span>;
}

function CopyTebraId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try { await navigator.clipboard.writeText(id); setCopied(true); } catch { /* clipboard blocked: the ID stays visible to copy by hand */ }
  }
  return <button className="secondary" type="button" onClick={copy}>{copied ? 'Copied' : 'Copy Tebra ID'}</button>;
}

function NextVisitCard({ visit, appointments, now, inCalendar }: { visit: CalendarAppointment; appointments: CalendarAppointment[]; now: Date; inCalendar: boolean }) {
  const movedFrom = visit.rescheduled_from_id ? appointments.find((item) => item.id === visit.rescheduled_from_id) : undefined;
  return <article className={`visit-hero ${visit.status}`}>
    <header>
      <div><p className="visit-kicker">{visitKicker(visit, now)}</p><h3>{visitDayLabel(visit.start_utc)}</h3><p className="visit-time">{visitTimeRange(visit.start_utc, visit.end_utc)} · {visit.duration_minutes} min</p></div>
      <StatusBadge visit={visit} />
    </header>
    <dl className="visit-facts">
      <div><dt>Clinician</dt><dd>{clinicianOf(visit)}</dd></div>
      <div><dt>Clinic</dt><dd>{visit.clinic}</dd></div>
      <div><dt>Visit type</dt><dd>{visit.visit_label}</dd></div>
      <div><dt>Tebra ID</dt><dd>{visit.tebra_appointment_id ? `#${visit.tebra_appointment_id}` : 'Not recorded'}</dd></div>
      <div><dt>Booked by</dt><dd>{visit.booked_by ?? 'Not recorded'}</dd></div>
      <div><dt>Case</dt><dd>{visit.service}</dd></div>
    </dl>
    {visit.rescheduled_from_id && <p className="visit-moved"><span aria-hidden="true">↻</span> {rescheduleNote(visit, movedFrom, 'from')}</p>}
    <div className="visit-actions">
      {inCalendar
        ? <Link className="primary" href={visitHref(visit)}>Open in calendar <span aria-hidden="true">→</span></Link>
        : <span className="visit-row-old">Older than calendar · look it up in Tebra</span>}
      {visit.tebra_appointment_id && <CopyTebraId id={visit.tebra_appointment_id} />}
    </div>
  </article>;
}

function NoVisit({ detail }: { detail: LeadDetail }) {
  const booked = detail.lead.stage === 'booked';
  const hasHistory = detail.appointments.length > 0;
  return <>
    <div className="empty-appointment"><span><CalendarIcon size={34} /></span>
      <h2>{hasHistory ? 'No upcoming visit' : booked ? 'No visit in Tebra yet' : 'No appointment booked'}</h2>
      <p>{hasHistory ? 'Earlier visits were cancelled or moved. See the booking history below.' : 'Visits booked by the AI agents appear here as soon as Tebra confirms them.'}</p>
    </div>
    {booked && !hasHistory && <Alert>Moving a lead to Booked only changes its stage here; it does not book a visit in Tebra.</Alert>}
  </>;
}

function HistoryRow({ visit, appointments, current, inCalendar }: { visit: CalendarAppointment; appointments: CalendarAppointment[]; current: boolean; inCalendar: boolean }) {
  const movedTo = visit.rescheduled_to_id ? appointments.find((item) => item.id === visit.rescheduled_to_id) : undefined;
  const className = `visit-row ${visit.status}${current ? ' current' : ''}`;
  const body = <>
    <time dateTime={visit.start_utc}>{visitShortLabel(visit.start_utc)}</time>
    <div>
      <strong>{visit.visit_label}</strong>
      <span>{visit.clinic} · {clinicianOf(visit)}</span>
      {visit.status === 'rescheduled' && <span className="visit-row-moved">{rescheduleNote(visit, movedTo, 'to')}</span>}
    </div>
    <StatusBadge visit={visit} />
  </>;
  // Visits older than the calendar's data window would open on an empty day, so they get no link;
  // the Tebra ID stays visible to look the visit up in Tebra.
  if (!inCalendar) return <div className={className}>
    {body}
    <span className="visit-row-old" title="The calendar only shows recent visits. Look this one up in Tebra.">Older than calendar{visit.tebra_appointment_id ? ` · Tebra #${visit.tebra_appointment_id}` : ''}</span>
  </div>;
  return <Link className={className} href={visitHref(visit)} aria-label={`${visit.visit_label} on ${visitShortLabel(visit.start_utc)}, ${STATUS_LABEL[visit.status]}. View in calendar`}>
    {body}
    <span className="visit-row-go">View in calendar <span aria-hidden="true">→</span></span>
  </Link>;
}

/** Appointments tab: the next visit up front, then every booking newest first, each linked to the calendar. */
export function LeadAppointmentsTab({ detail, appointmentsFrom }: { detail: LeadDetail; appointmentsFrom: string | null }) {
  const { appointments } = detail;
  const next = heroVisit(appointments, detail.next_visit_id);
  // Read once per mount: "upcoming" vs "last visit" does not need to tick while the tab is open.
  const [now] = useState(() => new Date());
  return <div className="two-col wide-left">
    <div className="stack">
      <Panel title={next && Date.parse(next.start_utc) < now.valueOf() ? 'Last visit' : 'Next visit'}>
        {next ? <NextVisitCard visit={next} appointments={appointments} now={now} inCalendar={!beforeCalendarWindow(next, appointmentsFrom)} /> : <NoVisit detail={detail} />}
      </Panel>
      <Panel title="Booking history">
        {appointments.length ? <>
          <p className="panel-note">Newest first · select a visit to see it in the calendar</p>
          <div className="visit-history">{historyOrder(appointments).map((visit) => <HistoryRow visit={visit} appointments={appointments} current={visit.id === next?.id} inCalendar={!beforeCalendarWindow(visit, appointmentsFrom)} key={visit.id} />)}</div>
        </> : <Empty title="No booking history" body="Appointment records will appear here after a booking is created." />}
      </Panel>
    </div>
    <div className="stack">
      <Panel title="Appointment preferences">
        <dl className="detail-list">
          <div><dt>Preferred location</dt><dd>{String(detail.lead.location ?? 'Not assigned')}</dd></div>
          <div><dt>Time zone</dt><dd>{timezoneLabel(detail.lead.timezone)}</dd></div>
          <div><dt>Appointment type</dt><dd>{next?.visit_label ?? 'Evaluation'}</dd></div>
        </dl>
      </Panel>
    </div>
  </div>;
}
