'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from '../nav';
import type { CalendarAppointment } from '../dashboard-data';
import { clinicianLabel, clock, dayLabel, initials, movedToLabel, STATUS_LABEL, timeRange } from './calendar-format';
import { CLINIC_TIME_ZONE } from './calendar-layout.ts';
import { OTHER_LOCATION } from './DayGrid';

type Props = {
  item: CalendarAppointment;
  byId: ReadonlyMap<string, CalendarAppointment>;
  /** Names of the active clinics; any other location is shown as not matched. */
  clinicNames: ReadonlySet<string>;
  /** Bottom sheet with a backdrop (phones) instead of the side panel. */
  sheet: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
};

/** Read-only details of one Tebra visit. Side panel on desktop, bottom sheet on phones. */
export function AppointmentDetails({ item, byId, clinicNames, sheet, onClose, onSelect }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onClose]);
  useEffect(() => { if (sheet) closeButton.current?.focus(); }, [sheet, item.id]);

  const movedFrom = item.rescheduled_from_id ? byId.get(item.rescheduled_from_id) : undefined;
  const movedTo = movedToLabel(item, byId);
  const location = locationText(item.clinic, clinicNames);
  const panel = (
    <aside className={`appointment-details cal-details${sheet ? ' is-sheet' : ''}`} aria-label="Appointment details" role={sheet ? 'dialog' : undefined} aria-modal={sheet || undefined}>
      <header>
        <h2>Appointment details</h2>
        <button ref={closeButton} type="button" className="detail-close" aria-label="Close appointment details" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" /></svg>
        </button>
      </header>
      <div className="appointment-person-heading">
        <span>{initials(item.patient_name)}</span>
        <div><h3>{item.patient_name}</h3><span className={`cal-status is-${item.status}`}>{STATUS_LABEL[item.status]}</span></div>
      </div>
      {movedTo && item.rescheduled_to_id && byId.has(item.rescheduled_to_id) && (
        <p className="cal-detail-note">This slot was rescheduled. <button type="button" className="cal-link" onClick={() => onSelect(item.rescheduled_to_id!)}>{movedTo}</button></p>
      )}
      {item.status === 'cancelled' && <p className="cal-detail-note is-cancelled">This visit was cancelled in Tebra.</p>}
      <dl>
        <div><dt>Case title:</dt><dd>{item.service}</dd></div>
        <div><dt>Practitioner:</dt><dd>{clinicianLabel(item)}</dd></div>
        <div><dt>Location:</dt><dd>{location}</dd></div>
        <div><dt>Date:</dt><dd>{dayLabel(item.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</dd></div>
        <div><dt>Time:</dt><dd>{timeRange(item)} PT</dd></div>
        <div><dt>Visit type:</dt><dd>{item.visit_label} · {item.duration_minutes} minutes</dd></div>
        <div><dt>Booked by:</dt><dd>{item.booked_by ?? 'Not recorded'}{item.booked_at ? ` · ${bookedOn(item.booked_at)}` : ''}</dd></div>
        {movedFrom && (
          <div><dt>Moved from:</dt><dd><button type="button" className="cal-link" onClick={() => onSelect(movedFrom.id)}>{dayLabel(movedFrom.date, { month: 'short', day: 'numeric' })}, {clock(movedFrom.start_utc)}</button></dd></div>
        )}
        <div><dt>Tebra ID:</dt><dd>{item.tebra_appointment_id ? <TebraId value={item.tebra_appointment_id} /> : 'Not synced yet'}</dd></div>
      </dl>
      <div className="appointment-detail-actions">
        {item.case_href
          ? <Link className="primary full" href={item.case_href}>View case</Link>
          : <p className="cal-detail-note">Not linked to a lead or inbound call yet.</p>}
        {item.booking_call_href && <Link className="secondary full" href={item.booking_call_href}>View booking call</Link>}
      </div>
    </aside>
  );
  if (!sheet) return panel;
  // Portalled so the sheet and its backdrop sit above the sticky top bar.
  return createPortal(
    <div className="appointments-workspace cal-sheet-layer">
      <button type="button" className="cal-sheet-scrim" aria-label="Close appointment details" tabIndex={-1} onClick={onClose} />
      {panel}
    </div>,
    document.body,
  );
}

function locationText(clinic: string, clinicNames: ReadonlySet<string>): string {
  if (clinicNames.has(clinic)) return `${clinic} · Rausch PT`;
  return clinic === OTHER_LOCATION ? 'Location not matched to a clinic' : `${clinic} · not matched to a clinic`;
}

function bookedOn(iso: string): string {
  const instant = new Date(iso);
  return Number.isNaN(instant.valueOf()) ? '' : instant.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: CLINIC_TIME_ZONE });
}

function TebraId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <span className="cal-tebra-id">
      <code>{value}</code>
      <button type="button" className="cal-copy" onClick={copy} aria-label={`Copy Tebra ID ${value}`}>{copied ? 'Copied' : 'Copy'}</button>
      <span className="sr-only" role="status">{copied ? 'Tebra ID copied' : ''}</span>
    </span>
  );
}
