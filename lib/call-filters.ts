// Calls page filters: URL <-> CallFilters. Isomorphic (browser and server); same style as lib/lead-filters.ts.

import type { CallOutcome } from '../components/dashboard/dashboard-data.ts';
import { DATE_PRESETS, isClinicDay, parseLocation, type DatePreset } from './lead-filters.ts';

export type CallDirection = 'all' | 'inbound' | 'outbound';
/** The Calls page has no smart default. */
export type CallDatePreset = Exclude<DatePreset, 'smart'>;

export type CallFilters = {
  direction: CallDirection;
  preset: CallDatePreset;
  /** Custom range only: inclusive clinic days. */
  from: string | null;
  to: string | null;
  /** [] = every outcome. */
  outcome: CallOutcome[];
  location: string | null;
  q: string;
};

export const DEFAULT_CALL_FILTERS: CallFilters = { direction: 'all', preset: 'last7', from: null, to: null, outcome: [], location: null, q: '' };

export const CALL_DATE_PRESETS: readonly CallDatePreset[] = DATE_PRESETS.filter((p): p is CallDatePreset => p !== 'smart');
export const CALL_OUTCOMES: readonly CallOutcome[] = ['booked', 'rescheduled', 'cancelled', 'no_answer', 'needs_staff', 'answered'];
const DIRECTIONS: readonly CallDirection[] = ['all', 'inbound', 'outbound'];

type Params = Pick<URLSearchParams, 'get'>;

const oneOf = <T extends string>(list: readonly T[], value: string | null): T | null => (value && (list as readonly string[]).includes(value) ? (value as T) : null);
const text = (value: string | null) => (value ?? '').trim();

/** Comma list of outcomes; unknown values dropped, fixed order kept. */
export function parseOutcomes(value: string | null): CallOutcome[] {
  const wanted = new Set(text(value).split(',').map((s) => s.trim()));
  return CALL_OUTCOMES.filter((outcome) => wanted.has(outcome));
}

/** URL -> filters (params: direction, date, from, to, outcome, location, q). Bad values (and date=custom with no valid from/to) fall back to the default. */
export function parseCallFilters(params: Params): CallFilters {
  const from = isClinicDay(params.get('from')) ? params.get('from') : null;
  const to = isClinicDay(params.get('to')) ? params.get('to') : null;
  const asked = oneOf(CALL_DATE_PRESETS, params.get('date'));
  // A custom range with no valid day would show every call; fall back to the default instead.
  const preset = asked && !(asked === 'custom' && !from && !to) ? asked : DEFAULT_CALL_FILTERS.preset;
  const custom = preset === 'custom';
  return {
    direction: oneOf(DIRECTIONS, params.get('direction')) ?? DEFAULT_CALL_FILTERS.direction,
    preset,
    from: custom ? from : null,
    to: custom ? to : null,
    outcome: parseOutcomes(params.get('outcome')),
    location: parseLocation(params.get('location')),
    q: text(params.get('q')),
  };
}

/** Filters -> URL params, omitting defaults. */
export function serializeCallFilters(f: CallFilters): URLSearchParams {
  const out = new URLSearchParams();
  if (f.direction !== DEFAULT_CALL_FILTERS.direction) out.set('direction', f.direction);
  if (f.preset !== DEFAULT_CALL_FILTERS.preset) out.set('date', f.preset);
  if (f.preset === 'custom') {
    if (isClinicDay(f.from)) out.set('from', f.from);
    if (isClinicDay(f.to)) out.set('to', f.to);
  }
  const outcome = CALL_OUTCOMES.filter((o) => f.outcome.includes(o));
  if (outcome.length) out.set('outcome', outcome.join(','));
  if (f.location) out.set('location', f.location);
  if (f.q.trim()) out.set('q', f.q.trim());
  return out;
}

export function isDefaultCallFilters(f: CallFilters): boolean {
  return serializeCallFilters(f).toString() === '';
}
