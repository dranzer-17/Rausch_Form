'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallOutcome, CallPage } from '../dashboard-data';
import { dashboardFetch } from '../dashboard-client';
import { Alert, Empty, PageTitle, Panel } from '../ui';
import { useInfiniteScroll } from '../use-infinite-scroll';
import { CALL_OUTCOMES, serializeCallFilters } from '../../../lib/call-filters';
import { CallsFilterBar } from './CallsFilterBar';
import { CallsTable } from './CallsTable';
import { useCallFilters } from './use-call-filters';
import './calls.css';

const PAGE_SIZE = 30;

/** How each outcome reads in the summary line: '12 booked · 8 need staff'. */
const SUMMARY_WORD: Record<CallOutcome, string> = {
  booked: 'booked', rescheduled: 'rescheduled', cancelled: 'cancelled',
  no_answer: 'no answer', needs_staff: 'need staff', answered: 'answered',
};

type Loaded = { query: string; page: CallPage } | { query: string; error: true };

async function fetchCalls(query: string, cursor: string | null, signal: AbortSignal): Promise<CallPage> {
  const params = new URLSearchParams(query);
  params.set('limit', String(PAGE_SIZE));
  if (cursor) params.set('cursor', cursor);
  const response = await dashboardFetch(`/api/dashboard/calls?${params.toString()}`, { signal });
  if (!response.ok) throw new Error(`calls ${response.status}`);
  return response.json() as Promise<CallPage>;
}

/** 'N calls · x booked · y need staff …'. With an outcome filter only the chosen outcomes are listed. */
function summaryLine(page: CallPage, chosen: readonly CallOutcome[]) {
  const shown = chosen.length ? chosen : CALL_OUTCOMES;
  const parts = shown.filter((outcome) => (page.outcome_counts[outcome] ?? 0) > 0)
    .map((outcome) => `${page.outcome_counts[outcome]} ${SUMMARY_WORD[outcome]}`);
  return [`${page.total} ${page.total === 1 ? 'call' : 'calls'}`, ...parts].join(' · ');
}

/** Every AI call, inbound and outbound, one row per call, newest first. */
export function CallsPage({ defaultLocation, locations }: { defaultLocation: string | null; locations: readonly string[] }) {
  const { filters, effective, update, reset } = useCallFilters(defaultLocation);
  const query = serializeCallFilters(effective).toString();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  // One request per cursor, and a filter change cancels any page still in flight.
  const moreRequest = useRef<{ cursor: string; controller: AbortController } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchCalls(query, null, controller.signal)
      .then((page) => setLoaded({ query, page }))
      .catch((error) => { if (error?.name !== 'AbortError') setLoaded({ query, error: true }); });
    return () => {
      controller.abort();
      moreRequest.current?.controller.abort();
      moreRequest.current = null;
    };
  }, [query, retry]);

  const current = loaded?.query === query ? loaded : null;
  const page = current && 'page' in current ? current.page : null;
  const failed = Boolean(current && 'error' in current);
  const nextCursor = page?.next_cursor ?? null;

  const loadMore = useCallback(() => {
    if (!nextCursor || moreRequest.current?.cursor === nextCursor) return;
    const controller = new AbortController();
    moreRequest.current = { cursor: nextCursor, controller };
    setLoadingMore(true);
    fetchCalls(query, nextCursor, controller.signal)
      .then((more) => setLoaded((state) => state?.query === query && 'page' in state && state.page.next_cursor === nextCursor
        ? { query, page: { ...more, items: [...state.page.items, ...more.items] } }
        : state))
      .catch(() => { /* aborted by a filter change, or the next scroll tries again */ })
      .finally(() => {
        if (moreRequest.current?.controller === controller) moreRequest.current = null;
        setLoadingMore(false);
      });
  }, [nextCursor, query]);

  const sentinelRef = useInfiniteScroll({ root: scrollRef, enabled: Boolean(nextCursor) && !loadingMore, onLoadMore: loadMore });

  return <>
    <PageTitle title="Calls" subtitle="Every AI call, inbound and outbound, newest first. One row per call." />
    <CallsFilterBar filters={filters} effectiveLocation={effective.location} locations={locations} outcomeCounts={page?.outcome_counts ?? null} onChange={update} onReset={reset} />
    <p className="calls-summary" role="status">{page ? summaryLine(page, effective.outcome) : failed ? '' : 'Loading calls…'}</p>
    {failed ? <Panel><Alert tone="warning">The calls could not be loaded.</Alert><button className="secondary" type="button" onClick={() => { setLoaded(null); setRetry((value) => value + 1); }}>Try again</button></Panel>
      : page && !page.items.length ? <Panel><Empty title="No calls match" body="Try another date range, direction, outcome or clinic." /></Panel>
        : <CallsTable items={page?.items ?? []} total={page?.total ?? 0} loading={!page} loadingMore={loadingMore} hasMore={Boolean(nextCursor)} scrollRef={scrollRef} sentinelRef={sentinelRef} />}
  </>;
}
