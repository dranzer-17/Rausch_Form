'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseLeadFilters, serializeLeadFilters, type LeadFilters } from '@/lib/lead-filters';
import { usePathname, useRouter, useSearchParams } from '../nav';

/**
 * URL value of the Location filter meaning "every clinic", used to override a clinic picked
 * in the header. It never reaches the API (see apiLocation).
 */
export const ALL_LOCATIONS = 'all';

const SEARCH_DEBOUNCE_MS = 300;

/** True when the URL asks for every clinic (any letter case). */
const isAllLocations = (value: string | null) => value?.trim().toLowerCase() === ALL_LOCATIONS;

/** Location sent to the API: the URL value wins, else the header's clinic; 'all' = no limit. */
export function apiLocation(urlLocation: string | null, defaultLocation: string | null): string | null {
  if (isAllLocations(urlLocation)) return null;
  return urlLocation ?? defaultLocation;
}

/**
 * Lead filters live in the URL (shareable, back/forward restores them).
 * Each filter change pushes a history entry; typing in search replaces the
 * current entry after a short pause so every keystroke is not a back step.
 */
export function useLeadFilters() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const paramsKey = params.toString();
  // The 'all' override is read from the raw URL so it survives however the shared parser
  // treats it; in memory it is always the ALL_LOCATIONS sentinel.
  const filters = useMemo(() => {
    const parsed = parseLeadFilters(params);
    return isAllLocations(params.get('location')) ? { ...parsed, location: ALL_LOCATIONS } : parsed;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paramsKey is the stable identity of params
  }, [paramsKey]);
  const view = params.get('view') === 'list' ? 'list' : 'board';

  const hrefFor = useCallback((next: LeadFilters) => {
    const query = serializeLeadFilters(next);
    if (view === 'list') query.set('view', 'list');
    const text = query.toString();
    return text ? `${pathname}?${text}` : pathname;
  }, [pathname, view]);

  const setFilters = useCallback((next: LeadFilters) => router.push(hrefFor(next), { scroll: false }), [router, hrefFor]);

  // Search box text runs ahead of the URL while the user types.
  const [search, setSearchText] = useState(filters.q);
  const [syncedQ, setSyncedQ] = useState(filters.q);
  if (syncedQ !== filters.q) { setSyncedQ(filters.q); setSearchText(filters.q); }

  const timer = useRef<number | undefined>(undefined);
  const latest = useRef({ filters, hrefFor });
  useEffect(() => { latest.current = { filters, hrefFor }; });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setSearch = useCallback((text: string) => {
    setSearchText(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const current = latest.current;
      if (current.filters.q === text.trim()) return;
      router.replace(current.hrefFor({ ...current.filters, q: text }), { scroll: false });
    }, SEARCH_DEBOUNCE_MS);
  }, [router]);

  const viewHref = useCallback((mode: 'board' | 'list') => {
    const query = serializeLeadFilters(filters);
    if (mode === 'list') query.set('view', 'list');
    const text = query.toString();
    return text ? `${pathname}?${text}` : pathname;
  }, [filters, pathname]);

  return { filters, setFilters, search, setSearch, view, viewHref } as const;
}
