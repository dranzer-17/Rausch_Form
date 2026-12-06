'use client';

import type { CalendarAppointment } from '../dashboard-data';
import { clock, dayLabel } from './calendar-format';
import { monthGridDays } from './calendar-layout.ts';

const SHOWN_PER_DAY = 3;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STATUS_ORDER = { scheduled: 0, rescheduled: 1, cancelled: 2 } as const;
/** Live visits fill the three visible rows first; old and cancelled slots fold into '+N more'. */
const liveFirst = (a: CalendarAppointment, b: CalendarAppointment) =>
  STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || Date.parse(a.start_utc) - Date.parse(b.start_utc);

type Props = {
  anchor: string;
  today: string;
  items: CalendarAppointment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDay: (day: string) => void;
};

/** Six-week month grid. Each day lists up to three visits; '+N more' opens the day view. */
export function MonthGrid({ anchor, today, items, selectedId, onSelect, onOpenDay }: Props) {
  const month = anchor.slice(0, 7);
  return (
    <div className="schedule-month">
      <div className="month-weekdays">{WEEKDAYS.map((label) => <span key={label}>{label}</span>)}</div>
      <div className="month-grid">
        {monthGridDays(anchor).map((day) => {
          const dayItems = items.filter((item) => item.date === day).sort(liveFirst);
          const hidden = dayItems.length - SHOWN_PER_DAY;
          return (
            <div key={day} className={`month-day${day.slice(0, 7) !== month ? ' outside' : ''}${day === today ? ' is-today' : ''}`}>
              <button type="button" className="month-day-number" aria-label={`Open ${dayLabel(day)}`} onClick={() => onOpenDay(day)}>{Number(day.slice(8))}</button>
              {dayItems.slice(0, SHOWN_PER_DAY).map((item) => (
                <button type="button" key={item.id} data-appointment-id={item.id} className={`month-booking is-${item.status}${selectedId === item.id ? ' selected' : ''}`} onClick={() => onSelect(item.id)}>
                  {clock(item.start_utc)} · {item.patient_name}
                </button>
              ))}
              {hidden > 0 && <button type="button" className="cal-month-more" onClick={() => onOpenDay(day)}>+{hidden} more</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
