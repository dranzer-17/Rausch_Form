'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { CalendarAppointment } from '../dashboard-data';
import { AppointmentCard } from './AppointmentCard';
import { clock, hourLabel, movedToLabel } from './calendar-format';
import { blockGeometry, layoutLanes, type HourRange, type OverflowGroup, type PlacedVisit } from './calendar-layout.ts';

export type TimeColumn = {
  key: string;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  highlight?: boolean;
  items: CalendarAppointment[];
};

type Props = {
  columns: TimeColumn[];
  range: HourRange;
  hourHeight: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  byId: ReadonlyMap<string, CalendarAppointment>;
  /** Blocks shorter than this many pixels show two lines instead of three. */
  compactBelowPx: number;
  className?: string;
};

/** Hour rows with one positioned column per clinic (day view) or per day (week view). Read-only. */
export function TimeGrid({ columns, range, hourHeight, selectedId, onSelect, byId, compactBelowPx, className = '' }: Props) {
  const hours = Array.from({ length: range.endHour - range.startHour }, (_, index) => range.startHour + index);
  const gridStyle = { '--columns': columns.length || 1, '--hour-height': `${hourHeight}px` } as CSSProperties;
  return (
    <div className="schedule-grid-scroll">
      <div className={`cal-time-grid ${className}`} style={gridStyle}>
        <div className="cal-grid-header">
          <span />
          {columns.map((column) => (
            <div key={column.key} className={column.highlight ? 'is-today' : undefined}>
              <strong title={typeof column.title === 'string' ? column.title : undefined}>{column.title}</strong>
              {column.subtitle && <small>{column.subtitle}</small>}
              {column.meta && <span className="cal-column-meta">{column.meta}</span>}
            </div>
          ))}
        </div>
        <div className="cal-grid-body">
          <div className="cal-hour-labels" aria-hidden="true">{hours.map((hour) => <time key={hour}>{hourLabel(hour)}</time>)}</div>
          {columns.map((column) => (
            <TimeGridColumn key={column.key} column={column} range={range} hourHeight={hourHeight} selectedId={selectedId}
              onSelect={onSelect} byId={byId} compactBelowPx={compactBelowPx} />
          ))}
        </div>
      </div>
    </div>
  );
}

function TimeGridColumn({ column, range, hourHeight, selectedId, onSelect, byId, compactBelowPx }: Omit<Props, 'columns' | 'className'> & { column: TimeColumn }) {
  const { placed, overflow } = layoutLanes(column.items);
  return (
    <div className="cal-column" role="list" aria-label={typeof column.title === 'string' ? column.title : undefined}>
      {placed.map(({ item, lane, lanes, startMinutes, endMinutes }) => {
        const box = blockGeometry({ startMinutes, endMinutes }, range, hourHeight);
        const style: CSSProperties = { top: box.top + 2, height: Math.max(box.height - 4, 18), left: `calc(${(lane / lanes) * 100}% + 3px)`, width: `calc(${100 / lanes}% - 6px)` };
        return (
          <div role="listitem" key={item.id} className="cal-block" style={style}>
            <AppointmentCard item={item} selected={selectedId === item.id} onSelect={onSelect} movedTo={movedToLabel(item, byId)} compact={box.height < compactBelowPx} />
          </div>
        );
      })}
      {overflow.map((group) => (
        <MorePill key={group.startMinutes} group={group} bottom={pillBottom(group, placed, range, hourHeight)} selectedId={selectedId} onSelect={onSelect} />
      ))}
    </div>
  );
}

const PILL_INSET = 6;

/** Pill sits in the bottom-right corner of the last-lane block it overlaps, clear of the card's text. */
function pillBottom(group: OverflowGroup<CalendarAppointment>, placed: PlacedVisit<CalendarAppointment>[], range: HourRange, hourHeight: number): number {
  const host = placed.filter((entry) => entry.startMinutes <= group.startMinutes && entry.endMinutes > group.startMinutes)
    .sort((a, b) => b.lane - a.lane)[0];
  const span = host ?? { startMinutes: group.startMinutes, endMinutes: group.startMinutes + 60 };
  const box = blockGeometry(span, range, hourHeight);
  return box.top + box.height - PILL_INSET;
}

/** '+N more' for visits that do not fit in the lanes; opens a list of them. */
function MorePill({ group, bottom, selectedId, onSelect }: { group: OverflowGroup<CalendarAppointment>; bottom: number; selectedId: string | null; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  const count = group.items.length;
  const holdsSelection = group.items.some((item) => item.id === selectedId);
  return (
    <div ref={root} className={`cal-more${holdsSelection ? ' holds-selection' : ''}`} style={{ top: bottom, transform: 'translateY(-100%)' }}>
      <button type="button" className="cal-more-pill" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        +{count} more
      </button>
      {open && (
        <ul className="cal-more-list" aria-label={`${count} more ${count === 1 ? 'visit' : 'visits'}`}>
          {group.items.map((item) => (
            <li key={item.id}>
              <button type="button" className={`is-${item.status}${selectedId === item.id ? ' selected' : ''}`} onClick={() => { onSelect(item.id); setOpen(false); }}>
                <small>{clock(item.start_utc)}</small>
                <strong>{item.patient_name}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
