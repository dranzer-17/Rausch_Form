import { filterChips, SMART_RECENT_DAYS, type FilterChip, type LeadFilters } from '@/lib/lead-filters';
import { ALL_LOCATIONS } from './use-lead-filters';

type ActiveFilterChipsProps = {
  filters: LeadFilters;
  onRemove: (key: FilterChip['key']) => void;
  /** Cards matching every filter; null while loading. */
  matchCount: number | null;
};

/** 'All Locations' only undoes the header clinic, so it is not shown as a filter chip. */
const visibleChips = (filters: LeadFilters) =>
  filterChips(filters).filter((chip) => !(chip.key === 'location' && filters.location === ALL_LOCATIONS));

/** One removable chip per active filter, plus how many leads match. */
export function ActiveFilterChips({ filters, onRemove, matchCount }: ActiveFilterChipsProps) {
  const chips = visibleChips(filters);
  const matches = matchCount === null ? null : `${matchCount} ${matchCount === 1 ? 'lead matches' : 'leads match'}`;
  return <div className="lead-filter-chips" aria-live="polite">
    {chips.map((chip) => <span className="lead-filter-chip" key={chip.key}>
      {chip.label}
      <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={() => onRemove(chip.key)}>×</button>
    </span>)}
    {filters.preset === 'smart' && (filters.q.trim()
      ? <span className="filter-help"><b>Searching all time</b> — search ignores the Smart default date limit</span>
      : <span className="filter-help"><b>Smart default</b> — Open columns: all time · Booked/Closed: last {SMART_RECENT_DAYS} days</span>)}
    {matches && <span className="filter-count">{matches}</span>}
  </div>;
}
