'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { customRangeLabel, isClinicDay, PRESET_LABEL, resolveDateRange, shiftDay, clinicDayOf, SMART_RECENT_DAYS, type DateField, type DatePreset } from '@/lib/lead-filters';
import { ChevronIcon } from '../dashboard-controls';
import './leads.css';

/** Space kept between the popover's bottom edge and the window edge (6px offset + margin). */
const POPOVER_VIEWPORT_GAP = 18;
/** Below this the page scrolls instead; the footer stays pinned inside the popover. */
const POPOVER_MIN_HEIGHT = 260;

export type DateFilterValue<P extends DatePreset = DatePreset> = { preset: P; field: DateField; from: string | null; to: string | null };

type DateFilterProps<P extends DatePreset> = {
  value: DateFilterValue<P>;
  onChange: (value: DateFilterValue<P>) => void;
  /** Presets offered in the list, in order. Include 'custom' to enable the calendar. */
  presets: readonly P[];
  /** Created date / Last activity switch (lead board and list only). */
  showFieldToggle: boolean;
};

const FIELD_HELP = 'Created = when the lead came in · Last activity = last call/SMS';
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function CalendarGlyph() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
}

/** 'YYYY-MM' of a day, and month arithmetic on it. */
const monthOf = (day: string) => day.slice(0, 7);
function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}
const monthTitle = (month: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00Z`));
const longDay = (day: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${day}T00:00:00Z`));
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** Six-week grid of days (Sunday first) that covers the month. */
function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const weekday = new Date(`${first}T00:00:00Z`).getUTCDay();
  const start = shiftDay(first, -weekday);
  return Array.from({ length: 42 }, (_, index) => shiftDay(start, index));
}

function MonthGrid({ month, from, to, today, onPick, onPrev, onNext }: {
  month: string; from: string | null; to: string | null; today: string;
  onPick: (day: string) => void; onPrev?: () => void; onNext?: () => void;
}) {
  const days = monthGrid(month);
  const weeks = Array.from({ length: 6 }, (_, row) => days.slice(row * 7, row * 7 + 7));
  return <div className="date-month">
    <div className="date-month-head">
      {onPrev ? <button type="button" className="date-month-nav" aria-label="Previous month" onClick={onPrev}>‹</button> : <span />}
      <strong>{monthTitle(month)}</strong>
      {onNext ? <button type="button" className="date-month-nav" aria-label="Next month" onClick={onNext}>›</button> : <span />}
    </div>
    <table role="grid" aria-label={monthTitle(month)}>
      <thead><tr>{WEEKDAYS.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead>
      <tbody>{weeks.map((week) => <tr key={week[0]}>{week.map((day) => {
        // Days of the next/previous month are shown greyed and never highlighted.
        if (monthOf(day) !== month) return <td key={day} className="outside"><span aria-hidden="true">{Number(day.slice(8))}</span></td>;
        const inRange = !!from && day >= from && day <= (to ?? from);
        const classes = [inRange && 'in-range', day === from && 'range-start', day === (to ?? from) && 'range-end', day === today && 'today'].filter(Boolean).join(' ');
        return <td key={day} className={classes}>
          <button type="button" disabled={day > today} aria-pressed={inRange} aria-label={longDay(day)} onClick={() => onPick(day)}>{Number(day.slice(8))}</button>
        </td>;
      })}</tr>)}</tbody>
    </table>
  </div>;
}

/** Trigger label: the preset name, or the custom range. */
export function dateFilterLabel(value: DateFilterValue) {
  return value.preset === 'custom' ? customRangeLabel(value.from, value.to) : PRESET_LABEL[value.preset];
}

/**
 * Date dropdown: preset list, optional Created/Last activity switch and a two-month
 * range calendar. Changes are drafted inside the popover and only sent on Apply.
 */
export function DateFilter<P extends DatePreset>({ value, onChange, presets, showFieldToggle }: DateFilterProps<P>) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [viewMonth, setViewMonth] = useState('');
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const popoverId = useId();
  const today = useMemo(() => (open ? clinicDayOf(new Date()) : ''), [open]);
  const allowCustom = (presets as readonly DatePreset[]).includes('custom');

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('.date-trigger')?.focus(); } };
    // Keep the whole popover (and its Apply button) inside the viewport on short screens.
    const fit = () => {
      const trigger = root.current?.getBoundingClientRect();
      if (trigger) setMaxHeight(Math.max(POPOVER_MIN_HEIGHT, window.innerHeight - trigger.bottom - POPOVER_VIEWPORT_GAP));
    };
    fit();
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', fit);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', fit);
    };
  }, [open]);

  // On short screens the popover scrolls; start at the top so the Created/Last activity toggle
  // is always seen when it opens or switches to Custom range.
  const showingCustom = draft.preset === 'custom';
  useLayoutEffect(() => {
    if (open && popover.current) popover.current.scrollTop = 0;
  }, [open, showingCustom]);

  function toggle() {
    if (open) { setOpen(false); return; }
    const now = clinicDayOf(new Date());
    const current = resolveDateRange(value, now);
    setDraft(value);
    // Right-hand month = the month the range ends in (or this month).
    setViewMonth(addMonths(monthOf(current.to ?? current.from ?? now), -1));
    setOpen(true);
  }

  const range = today ? resolveDateRange(draft, today) : { from: null, to: null };

  function pickDay(day: string) {
    const custom = 'custom' as P;
    // First click (or a click after a full range) starts a new range; the second closes it.
    if (draft.preset !== 'custom' || !draft.from || draft.to) { setDraft({ ...draft, preset: custom, from: day, to: null }); return; }
    const [from, to] = day < draft.from ? [day, draft.from] : [draft.from, day];
    setDraft({ ...draft, preset: custom, from, to });
  }

  function pickPreset(preset: P) {
    setDraft({ ...draft, preset, from: null, to: null });
    if (preset !== 'custom') {
      const next = resolveDateRange({ preset, from: null, to: null }, today);
      if (next.to) setViewMonth(addMonths(monthOf(next.to), -1));
    }
  }

  function setEdge(edge: 'from' | 'to', day: string) {
    // Editing one end of a preset keeps the preset's other end.
    const next = { ...draft, preset: 'custom' as P, from: range.from, to: range.to, [edge]: isClinicDay(day) ? day : null };
    // Typing an end before the start swaps them, so the range is never empty.
    if (next.from && next.to && next.from > next.to) [next.from, next.to] = [next.to, next.from];
    setDraft(next);
  }

  const incomplete = draft.preset === 'custom' && !(draft.from && draft.to);
  function apply() {
    if (incomplete) return;
    onChange(draft);
    setOpen(false);
  }

  const footer = draft.preset === 'smart'
    ? `Open columns: all time · Booked/Closed: last ${SMART_RECENT_DAYS} days`
    : draft.preset === 'all' ? 'No date limit · applies to every column'
      : range.from && range.to ? `${daysBetween(range.from, range.to)} ${range.from === range.to ? 'day' : 'days'} selected · applies to every column`
        : 'Pick a start and an end day';

  // Highlighted while a real date limit applies (smart default and all time are not one).
  const active = value.preset !== 'smart' && value.preset !== 'all';
  return <div className="date-filter" ref={root}>
    <button type="button" className={`fbtn date-trigger ${active ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popoverId : undefined} onClick={toggle}>
      <CalendarGlyph /><em>Date:</em><span>{dateFilterLabel(value as DateFilterValue)}</span><ChevronIcon open={open} />
    </button>
    {open && <div className="date-popover" ref={popover} id={popoverId} role="dialog" aria-label="Date filter" style={maxHeight ? { '--date-popover-max': `${maxHeight}px` } as CSSProperties : undefined}>
      {showFieldToggle && <div className="date-popover-top">
        <strong>Filter by</strong>
        <div className="mini-seg" role="group" aria-label="Date field">
          {(['created', 'activity'] as const).map((field) => <button key={field} type="button" aria-pressed={draft.field === field} className={draft.field === field ? 'selected' : ''} onClick={() => setDraft({ ...draft, field })}>{field === 'created' ? 'Created date' : 'Last activity'}</button>)}
        </div>
        <small>{FIELD_HELP}</small>
      </div>}
      <ul className="date-presets" role="listbox" aria-label="Date range">
        {presets.map((preset) => <li key={preset}><button type="button" role="option" aria-selected={draft.preset === preset} className={draft.preset === preset ? 'selected' : ''} onClick={() => pickPreset(preset)}>
          {preset === 'custom' ? 'Custom range…' : PRESET_LABEL[preset]}{draft.preset === preset && <span aria-hidden="true">✓</span>}
        </button></li>)}
      </ul>
      {allowCustom && <div className="date-calendar">
        <div className="date-range-inputs">
          <input type="date" aria-label="From day" max={today} value={range.from ?? ''} onChange={(event) => setEdge('from', event.target.value)} />
          <span aria-hidden="true">→</span>
          <input type="date" aria-label="To day" max={today} value={range.to ?? ''} onChange={(event) => setEdge('to', event.target.value)} />
        </div>
        <MonthGrid month={viewMonth} from={range.from} to={range.to} today={today} onPick={pickDay} onPrev={() => setViewMonth(addMonths(viewMonth, -1))} />
        <MonthGrid month={addMonths(viewMonth, 1)} from={range.from} to={range.to} today={today} onPick={pickDay} onNext={addMonths(viewMonth, 1) < monthOf(today) ? () => setViewMonth(addMonths(viewMonth, 1)) : undefined} />
      </div>}
      <div className="date-popover-foot">
        <small>{footer}</small>
        <div>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="primary" disabled={incomplete} onClick={apply}>Apply</button>
        </div>
      </div>
    </div>}
  </div>;
}
