'use client';

import type { CalendarAppointment } from '../dashboard-data';
import { dayLabel, hoursText } from './calendar-format';
import { bookedHours, type HourRange } from './calendar-layout.ts';
import { TimeGrid, type TimeColumn } from './TimeGrid';

const WEEK_HOUR_HEIGHT = 64;

type Props = {
  days: string[];
  today: string;
  items: CalendarAppointment[];
  range: HourRange;
  selectedId: string | null;
  onSelect: (id: string) => void;
  byId: ReadonlyMap<string, CalendarAppointment>;
};

/** Seven day columns; each visit is placed by its start time and real length. */
export function WeekGrid({ days, today, items, range, selectedId, onSelect, byId }: Props) {
  const columns: TimeColumn[] = days.map((day) => {
    const dayItems = items.filter((item) => item.date === day);
    const hours = bookedHours(dayItems);
    return {
      key: day,
      title: dayLabel(day, { weekday: 'short', month: 'short', day: 'numeric' }),
      meta: hours ? `${hoursText(hours)} h booked` : undefined,
      highlight: day === today,
      items: dayItems,
    };
  });
  return <TimeGrid columns={columns} range={range} hourHeight={WEEK_HOUR_HEIGHT} selectedId={selectedId} onSelect={onSelect} byId={byId} compactBelowPx={56} className="is-week" />;
}
