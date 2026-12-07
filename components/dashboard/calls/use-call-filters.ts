'use client';

import { useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from '../nav';
import { DEFAULT_CALL_FILTERS, parseCallFilters, serializeCallFilters, type CallFilters } from '../../../lib/call-filters';

/**
 * URL value of `location` that means "every clinic" even when the header has one clinic picked.
 * Without it the header choice would always come back as the default.
 */
export const ALL_CLINICS = 'all';

export type CallFiltersState = {
  /** What the URL says (location may be ALL_CLINICS or null). Drives the controls. */
  filters: CallFilters;
  /** What the API gets: the URL location wins, else the header location. */
  effective: CallFilters;
  /** Merge a change into the URL. A new history entry, so Back restores the previous filters. */
  update: (patch: Partial<CallFilters>, options?: { replace?: boolean }) => void;
  reset: () => void;
};

/** Calls page filters live in the URL (shareable, Back button works). */
export function useCallFilters(defaultLocation: string | null): CallFiltersState {
  const params = useSearchParams();
  const router = useRouter();
  // The 'all' override is read from the raw URL: parseCallFilters turns it into null (same as "no
  // location"), which would fall back to the header clinic. In memory it is the ALL_CLINICS sentinel.
  const filters = useMemo(() => {
    const parsed = parseCallFilters(params);
    return params.get('location')?.trim().toLowerCase() === ALL_CLINICS ? { ...parsed, location: ALL_CLINICS } : parsed;
  }, [params]);
  const effective = useMemo<CallFilters>(() => ({
    ...filters,
    location: filters.location === ALL_CLINICS ? null : filters.location ?? defaultLocation,
  }), [filters, defaultLocation]);

  const navigate = useCallback((next: CallFilters, replace: boolean) => {
    const query = serializeCallFilters(next).toString();
    const href = query ? `/calls?${query}` : '/calls';
    if (replace) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  }, [router]);

  const update = useCallback((patch: Partial<CallFilters>, options?: { replace?: boolean }) => {
    navigate({ ...filters, ...patch }, Boolean(options?.replace));
  }, [filters, navigate]);

  const reset = useCallback(() => navigate(DEFAULT_CALL_FILTERS, false), [navigate]);

  return { filters, effective, update, reset };
}
