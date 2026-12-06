'use client';

import type { CSSProperties } from 'react';
import type { CalendarAppointment } from '../dashboard-data';
import { clinicianLabel, STATUS_LABEL, timeRange, visitSummary } from './calendar-format';

type Props = {
  item: CalendarAppointment;
  selected: boolean;
  onSelect: (id: string) => void;
  /** "Moved to 2:00 PM" for a rescheduled slot. */
  movedTo?: string | null;
  /** Short blocks (follow-ups in the week grid) drop the third line. */
  compact?: boolean;
  style?: CSSProperties;
};

/** One visit block in the day / week grid. Status drives the colour: scheduled, rescheduled (faded), cancelled (red). */
export function AppointmentCard({ item, selected, onSelect, movedTo = null, compact = false, style }: Props) {
  const range = timeRange(item);
  const status = STATUS_LABEL[item.status];
  return (
    <button
      type="button"
      data-appointment-id={item.id}
      className={`schedule-booking cal-card is-${item.status}${selected ? ' selected' : ''}${compact ? ' compact' : ''}`}
      style={style}
      onClick={() => onSelect(item.id)}
      aria-pressed={selected}
      aria-label={`${item.patient_name}, ${range} PT, ${clinicianLabel(item)}, ${item.visit_label}, ${status}`}
      title={`${range} PT · ${clinicianLabel(item)} · ${visitSummary(item)} · ${status}`}
    >
      <small><span className="cal-card-time">{range}</span>{movedTo && <span className="cal-card-moved"> · {movedTo}</span>}</small>
      <strong>{item.patient_name}</strong>
      {!compact && <span>{clinicianLabel(item)} · {visitSummary(item)}</span>}
    </button>
  );
}
