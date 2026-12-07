'use client';

import { useEffect, useRef, useState } from 'react';
import type { CallOutcome, CallOutcomeLabel } from '../dashboard-data';
import { ChevronIcon, SelectMenu } from '../dashboard-controls';
import { DateFilter } from '../leads/DateFilter';
import { CALL_DATE_PRESETS, CALL_OUTCOMES, DEFAULT_CALL_FILTERS, type CallDirection, type CallFilters } from '../../../lib/call-filters';
import { customRangeLabel, PRESET_LABEL } from '../../../lib/lead-filters';
import { ALL_CLINICS } from './use-call-filters';

export const OUTCOME_LABEL: Record<CallOutcome, CallOutcomeLabel> = {
  booked: 'Booked', rescheduled: 'Rescheduled', cancelled: 'Cancelled',
  no_answer: 'No answer', needs_staff: 'Needs staff', answered: 'Answered',
};

const DIRECTIONS: Array<{ value: CallDirection; label: string }> = [
  { value: 'all', label: 'All' }, { value: 'inbound', label: 'Inbound' }, { value: 'outbound', label: 'Outbound' },
];

const SEARCH_DEBOUNCE_MS = 300;

type FilterChange = (patch: Partial<CallFilters>, options?: { replace?: boolean }) => void;

function MapPinIcon() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 10c0 5.2-8 11-8 11S4 15.2 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
}

/** Multi-select of call outcomes. [] means every outcome. Counts (when known) follow the other filters. */
function OutcomeMenu({ value, counts, onChange }: { value: CallOutcome[]; counts: Record<CallOutcome, number> | null; onChange: (next: CallOutcome[]) => void }) {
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

  const summary = !value.length ? `All ${CALL_OUTCOMES.length}` : value.length === 1 ? OUTCOME_LABEL[value[0]] : `${value.length} selected`;
  function toggle(outcome: CallOutcome) {
    onChange(value.includes(outcome) ? value.filter((item) => item !== outcome) : CALL_OUTCOMES.filter((item) => item === outcome || value.includes(item)));
  }
  return <div className="calls-menu" ref={root}>
    <button type="button" className={`calls-filter-button${value.length ? ' on' : ''}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
      <em>Outcome:</em> {summary}<ChevronIcon open={open} />
    </button>
    {open && <div className="calls-menu-options" role="group" aria-label="Call outcomes">
      {CALL_OUTCOMES.map((outcome) => <label key={outcome}>
        <input type="checkbox" checked={value.includes(outcome)} onChange={() => toggle(outcome)} />{OUTCOME_LABEL[outcome]}
        {counts && <small>{counts[outcome] ?? 0}</small>}
      </label>)}
      <button type="button" className="link-button" disabled={!value.length} onClick={() => onChange([])}>Show every outcome</button>
    </div>}
  </div>;
}

/** Search box that writes to the URL after a short pause, without a history entry per key. */
function CallSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  // The URL changed elsewhere (Back, Clear filters): show what the URL says.
  if (value !== synced) { setSynced(value); setDraft(value); }
  // A parent re-render (a page of rows landing) must not restart the pause.
  const latestOnChange = useRef(onChange);
  useEffect(() => { latestOnChange.current = onChange; });
  useEffect(() => {
    if (draft.trim() === value) return;
    const timer = window.setTimeout(() => latestOnChange.current(draft.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, value]);
  return <label className="search-field calls-search"><span aria-hidden="true">⌕</span>
    <input type="search" aria-label="Search calls by caller name or number" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Search caller or number" />
  </label>;
}

export type CallsFilterBarProps = {
  filters: CallFilters;
  /** The clinic the API is using (URL value, else the header location). */
  effectiveLocation: string | null;
  locations: readonly string[];
  /** Calls per outcome under the other filters, for the Outcome menu; null while loading. */
  outcomeCounts: Record<CallOutcome, number> | null;
  onChange: FilterChange;
  onReset: () => void;
};

export function CallsFilterBar({ filters, effectiveLocation, locations, outcomeCounts, onChange, onReset }: CallsFilterBarProps) {
  const chips: Array<{ key: string; label: string; clear: Partial<CallFilters> }> = [];
  if (filters.direction !== 'all') chips.push({ key: 'direction', label: filters.direction === 'inbound' ? 'Inbound' : 'Outbound', clear: { direction: 'all' } });
  if (filters.preset !== DEFAULT_CALL_FILTERS.preset) chips.push({ key: 'date', label: filters.preset === 'custom' ? customRangeLabel(filters.from, filters.to) : PRESET_LABEL[filters.preset], clear: { preset: DEFAULT_CALL_FILTERS.preset, from: null, to: null } });
  filters.outcome.forEach((outcome) => chips.push({ key: `outcome-${outcome}`, label: OUTCOME_LABEL[outcome], clear: { outcome: filters.outcome.filter((item) => item !== outcome) } }));
  if (filters.location && filters.location !== ALL_CLINICS) chips.push({ key: 'location', label: filters.location, clear: { location: null } });
  if (filters.q) chips.push({ key: 'q', label: `“${filters.q}”`, clear: { q: '' } });

  return <>
    <div className="calls-filter-bar" role="group" aria-label="Filter calls">
      <div className="calls-direction" role="radiogroup" aria-label="Call direction">
        <span className="calls-direction-label" aria-hidden="true">Direction</span>
        {DIRECTIONS.map(({ value, label }) => <button type="button" role="radio" aria-checked={filters.direction === value} className={filters.direction === value ? 'selected' : ''} key={value} onClick={() => onChange({ direction: value })}>{label}</button>)}
      </div>
      <DateFilter
        value={{ preset: filters.preset, field: 'activity', from: filters.from, to: filters.to }}
        onChange={(next) => onChange({ preset: next.preset, from: next.from, to: next.to })}
        presets={CALL_DATE_PRESETS}
        showFieldToggle={false}
      />
      <OutcomeMenu value={filters.outcome} counts={outcomeCounts} onChange={(outcome) => onChange({ outcome })} />
      <SelectMenu className="calls-clinic" ariaLabel="Filter calls by clinic" icon={<MapPinIcon />}
        value={effectiveLocation ?? ALL_CLINICS}
        onChange={(value) => onChange({ location: value })}
        options={[{ value: ALL_CLINICS, label: 'All clinics' }, ...locations.map((location) => ({ value: location, label: location }))]} />
      <CallSearch value={filters.q} onChange={(q) => onChange({ q }, { replace: true })} />
    </div>
    {chips.length > 0 && <div className="calls-chips" aria-label="Active filters">
      {chips.map((chip) => <span className="calls-chip" key={chip.key}>{chip.label}<button type="button" aria-label={`Remove filter ${chip.label}`} onClick={() => onChange(chip.clear)}>×</button></span>)}
      <button type="button" className="link-button" onClick={onReset}>Clear filters</button>
    </div>}
  </>;
}
