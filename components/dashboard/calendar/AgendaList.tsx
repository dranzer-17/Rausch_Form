'use client';

import type { CalendarAppointment } from '../dashboard-data';
import { clinicianLabel, dayLabel, movedToLabel, STATUS_LABEL, timeRange } from './calendar-format';
import { AGENDA_DAYS, groupAgenda, shiftDay, statusCounts } from './calendar-layout.ts';

type Props = {
  start: string;
  today: string;
  items: CalendarAppointment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  byId: ReadonlyMap<string, CalendarAppointment>;
};

/** Visits for 14 days from `start`, grouped by day. The default view on phones. */
export function AgendaList({ start, today, items, selectedId, onSelect, byId }: Props) {
  const days = groupAgenda(items, start);
  if (!days.length) {
    return (
      <div className="schedule-empty">
        <strong>No visits in the next {AGENDA_DAYS} days</strong>
        <p>{dayLabel(start, { month: 'short', day: 'numeric' })} – {dayLabel(shiftDay(start, AGENDA_DAYS - 1), { month: 'short', day: 'numeric' })}. Choose another date or reset the filters.</p>
      </div>
    );
  }
  return (
    <div className="cal-agenda">
      {days.map((day) => (
        <section key={day.date} aria-labelledby={`agenda-${day.date}`}>
          <h3 id={`agenda-${day.date}`}>
            {dayLabel(day.date, { weekday: 'long', month: 'short', day: 'numeric' })}
            {day.date === today && <span className="cal-today-tag">Today</span>}
            <small>{dayCountText(day.items)}</small>
          </h3>
          <ul>
            {day.items.map((item) => {
              const movedTo = movedToLabel(item, byId);
              return (
                <li key={item.id}>
                  <button type="button" data-appointment-id={item.id} className={`cal-agenda-row is-${item.status}${selectedId === item.id ? ' selected' : ''}`} onClick={() => onSelect(item.id)} aria-pressed={selectedId === item.id}>
                    <time className="cal-card-time">{timeRange(item)}</time>
                    <span className="cal-agenda-main">
                      <strong>{item.patient_name}</strong>
                      <small>{clinicianLabel(item)} · {item.visit_label} · {item.clinic}{movedTo ? ` · ${movedTo}` : ''}</small>
                    </span>
                    <span className={`cal-status is-${item.status}`}>{STATUS_LABEL[item.status]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** "2 visits · 1 cancelled · 1 moved": only live visits count as visits, like the toolbar. */
function dayCountText(items: CalendarAppointment[]): string {
  const counts = statusCounts(items);
  const parts = [`${counts.scheduled} ${counts.scheduled === 1 ? 'visit' : 'visits'}`];
  if (counts.cancelled) parts.push(`${counts.cancelled} cancelled`);
  if (counts.rescheduled) parts.push(`${counts.rescheduled} moved`);
  return parts.join(' · ');
}
