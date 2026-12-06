'use client';

import { SelectMenu } from '../dashboard-controls';
import type { CalendarView } from './calendar-url.ts';

/** Filter value meaning "no filter". */
export const ALL = 'all';

const GRID_VIEWS: Array<{ value: Exclude<CalendarView, 'list'>; label: string }> = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

type Props = {
  view: CalendarView;
  date: string;
  isToday: boolean;
  periodTitle: string;
  onToday: () => void;
  onStep: (direction: -1 | 1) => void;
  onDate: (day: string) => void;
  onView: (view: CalendarView) => void;
};

function ChevronIcon({ next = false }: { next?: boolean }) {
  return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={next ? 'm7 4 6 6-6 6' : 'm13 4-6 6 6 6'} /></svg>;
}

/** Today, previous / next, a native date picker and the Day / Week / Month switch. */
export function CalendarToolbar({ view, date, isToday, periodTitle, onToday, onStep, onDate, onView }: Props) {
  const unit = view === 'month' ? 'month' : view === 'week' ? 'week' : view === 'list' ? '14 days' : 'day';
  return (
    <div className="schedule-toolbar cal-toolbar">
      <div className="schedule-date-controls">
        <button className="secondary" type="button" onClick={onToday}>Today</button>
        <button className="secondary icon-button" type="button" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)}><ChevronIcon /></button>
        <button className="secondary icon-button" type="button" aria-label={`Next ${unit}`} onClick={() => onStep(1)}><ChevronIcon next /></button>
        <input
          className="cal-date-input"
          type="date"
          aria-label="Go to date"
          value={date}
          onChange={(event) => { if (event.target.value) onDate(event.target.value); }}
        />
        <strong aria-live="polite">{periodTitle}</strong>
        {isToday && <span className="cal-today-tag">Today</span>}
        <small>Times in Pacific Time (PT)</small>
      </div>
      {view !== 'list' && (
        <div className="schedule-view-switch" role="group" aria-label="Calendar period">
          {GRID_VIEWS.map((item) => (
            <button type="button" key={item.value} aria-pressed={view === item.value} className={view === item.value ? 'active' : ''} onClick={() => onView(item.value)}>{item.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export type FilterOption = { value: string; label: string };

type FilterProps = {
  service: string;
  services: FilterOption[];
  clinician: string;
  clinicians: FilterOption[];
  onService: (value: string) => void;
  onClinician: (value: string) => void;
  onReset: () => void;
};

/** Case title and practitioner filters; options come from the loaded visits. */
export function CalendarFilters({ service, services, clinician, clinicians, onService, onClinician, onReset }: FilterProps) {
  const filtered = service !== ALL || clinician !== ALL;
  return (
    <div className="schedule-filters">
      <label>Case title:
        <SelectMenu ariaLabel="Filter appointments by case title" value={service} onChange={onService} options={[{ value: ALL, label: 'All cases' }, ...services]} />
      </label>
      <label>Practitioner:
        <SelectMenu ariaLabel="Filter appointments by practitioner" value={clinician} onChange={onClinician} options={[{ value: ALL, label: `All clinicians (${clinicians.length})` }, ...clinicians]} />
      </label>
      {filtered && <button className="schedule-reset" type="button" onClick={onReset}>Reset filters</button>}
    </div>
  );
}
