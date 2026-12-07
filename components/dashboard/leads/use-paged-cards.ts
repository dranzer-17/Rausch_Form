'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { serializeLeadFilters, type LeadFilters } from '@/lib/lead-filters';
import { dashboardFetch } from '../dashboard-client';
import { LEAD_STAGES, type BoardPage, type CardPage, type LeadCard, type LeadStage, type StageColumn } from '../dashboard-data';
import { useVisiblePolling } from '../use-visible-polling';

export const PAGE_SIZE = 25;
const MAX_REFRESH = 100;

export type PagedColumn = StageColumn & { loadingMore: boolean; error: boolean };
export type PagedBoard = Omit<BoardPage, 'columns'> & { columns: Record<LeadStage, PagedColumn> };
export type PagedList = CardPage & { loadingMore: boolean; error: boolean };

type Mode = 'board' | 'list';

function query(filters: LeadFilters, extra: Record<string, string | number | null>) {
  const params = serializeLeadFilters(filters);
  for (const [key, value] of Object.entries(extra)) if (value !== null) params.set(key, String(value));
  return params.toString();
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await dashboardFetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

/** Appends a page, skipping cards already shown (a card can shift pages between requests). */
function appendUnique(items: LeadCard[], page: LeadCard[]) {
  const seen = new Set(items.map((card) => card.id));
  return [...items, ...page.filter((card) => !seen.has(card.id))];
}

const toPagedBoard = (page: BoardPage): PagedBoard => ({
  ...page,
  columns: Object.fromEntries(LEAD_STAGES.map((stage) => [stage, { ...page.columns[stage], loadingMore: false, error: false }])) as Record<LeadStage, PagedColumn>,
});

/** A signal that aborts when either input does (AbortSignal.any is too new for older Safari). */
function eitherSignal(a: AbortSignal, b: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (a.aborted || b.aborted) abort();
  a.addEventListener('abort', abort, { once: true });
  b.addEventListener('abort', abort, { once: true });
  return controller.signal;
}

const refreshLimit = (loaded: number) => Math.min(MAX_REFRESH, Math.max(PAGE_SIZE, loaded));
const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/**
 * Paged cards for the board (one cursor per column) or the list (one cursor).
 * `filters` must be the API filters (location already resolved). A filter change aborts
 * every request of the old filters, so old pages never mix in. Every 60 s (and when
 * `refreshKey` changes) the loaded pages are fetched again in one request, keeping
 * the number of loaded cards, so the scroll position stays put.
 */
export function usePagedCards(mode: Mode, filters: LeadFilters, refreshKey: number) {
  const key = `${mode}|${query(filters, {})}`;
  const [board, setBoard] = useState<PagedBoard | null>(null);
  const [list, setList] = useState<PagedList | null>(null);
  const [failed, setFailed] = useState(false);

  // One controller per filter set; load-more requests share it.
  const generation = useRef<{ key: string; controller: AbortController } | null>(null);
  const inflight = useRef(new Set<string>());
  const loaded = useRef({ board, list });
  useEffect(() => { loaded.current = { board, list }; });

  const current = useCallback(() => {
    // A new filter set (or a remount after the unmount cleanup aborted it) starts a new generation.
    if (generation.current?.key !== key || generation.current.controller.signal.aborted) {
      generation.current?.controller.abort();
      inflight.current.clear();
      generation.current = { key, controller: new AbortController() };
    }
    return generation.current;
  }, [key]);

  // New filters: drop the old cards so skeletons show instead of stale results.
  const [shownKey, setShownKey] = useState(key);
  if (shownKey !== key) { setShownKey(key); setBoard(null); setList(null); setFailed(false); }
  useEffect(() => () => { generation.current?.controller.abort(); generation.current = null; }, []);

  const reload = useCallback((pollSignal: AbortSignal) => {
    const gen = current();
    const signal = eitherSignal(gen.controller.signal, pollSignal);
    const { board: shownBoard, list: shownList } = loaded.current;
    const apply = <T,>(set: (value: T) => void) => (value: T) => { if (generation.current === gen) { set(value); setFailed(false); } };
    const fail = (error: unknown) => { if (!isAbort(error) && generation.current === gen) setFailed(true); };
    if (mode === 'board') {
      const most = shownBoard ? Math.max(...LEAD_STAGES.map((stage) => shownBoard.columns[stage].items.length)) : 0;
      getJson<BoardPage>(`/api/dashboard/board?${query(filters, { limit: refreshLimit(most) })}`, signal).then(apply((page: BoardPage) => setBoard(toPagedBoard(page)))).catch(fail);
    } else {
      getJson<CardPage>(`/api/dashboard/cards?${query(filters, { limit: refreshLimit(shownList?.items.length ?? 0) })}`, signal)
        .then(apply((page: CardPage) => setList({ ...page, loadingMore: false, error: false }))).catch(fail);
    }
  }, [current, filters, mode]);

  useVisiblePolling(reload, [key, refreshKey]);

  const loadMoreColumn = useCallback((stage: LeadStage) => {
    const column = loaded.current.board?.columns[stage];
    if (!column?.next_cursor || column.loadingMore) return;
    const cursor = column.next_cursor;
    const token = `${stage}|${cursor}`;
    if (inflight.current.has(token)) return;
    inflight.current.add(token);
    const gen = current();
    const patch = (change: (column: PagedColumn) => PagedColumn) => setBoard((shown) => shown && generation.current === gen
      ? { ...shown, columns: { ...shown.columns, [stage]: change(shown.columns[stage]) } } : shown);
    patch((col) => ({ ...col, loadingMore: true, error: false }));
    getJson<CardPage>(`/api/dashboard/cards?${query(filters, { stage, cursor, limit: PAGE_SIZE })}`, gen.controller.signal)
      .then((page) => patch((col) => col.next_cursor !== cursor ? { ...col, loadingMore: false }
        : { ...col, items: appendUnique(col.items, page.items), next_cursor: page.next_cursor, total: page.total, loadingMore: false }))
      .catch((error) => { if (!isAbort(error)) patch((col) => ({ ...col, loadingMore: false, error: true })); })
      .finally(() => inflight.current.delete(token));
  }, [current, filters]);

  const loadMoreList = useCallback(() => {
    const shown = loaded.current.list;
    if (!shown?.next_cursor || shown.loadingMore) return;
    const cursor = shown.next_cursor;
    if (inflight.current.has(cursor)) return;
    inflight.current.add(cursor);
    const gen = current();
    const patch = (change: (value: PagedList) => PagedList) => setList((value) => value && generation.current === gen ? change(value) : value);
    patch((value) => ({ ...value, loadingMore: true, error: false }));
    getJson<CardPage>(`/api/dashboard/cards?${query(filters, { cursor, limit: PAGE_SIZE })}`, gen.controller.signal)
      .then((page) => patch((value) => value.next_cursor !== cursor ? { ...value, loadingMore: false }
        : { ...page, items: appendUnique(value.items, page.items), loadingMore: false, error: false }))
      .catch((error) => { if (!isAbort(error)) patch((value) => ({ ...value, loadingMore: false, error: true })); })
      .finally(() => inflight.current.delete(cursor));
  }, [current, filters]);

  return { board, setBoard, list, failed, loadMoreColumn, loadMoreList, retry: () => reload(new AbortController().signal) } as const;
}
