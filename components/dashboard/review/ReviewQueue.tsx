'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '../nav';
import type { CardPage, LeadCard, LeadStage } from '../dashboard-data';
import { dashboardFetch } from '../dashboard-client';
import { clinicDateTime, operationalMessage } from '../display';
import { Alert, Empty, PageTitle, Panel, StatusBadge, statusMeta } from '../ui';
import { SkeletonRows } from '../page-parts';
import { SourceChip } from '../leads/CallerChips';
import { useInfiniteScroll } from '../use-infinite-scroll';
import { DEFAULT_LEAD_FILTERS, serializeLeadFilters } from '../../../lib/lead-filters';
import './review.css';

const PAGE_SIZE = 25;

type StageAction = (path: string, method: string, body?: unknown, successMessage?: string) => Promise<Record<string, unknown> | null>;
type Loaded = { key: string; page: CardPage } | { key: string; error: true };

/**
 * Where Resolve sends a card. An inbound-only caller has no cadence: it closes, or stays Booked when
 * it has a live visit (Closed is not allowed then). A website lead that is already Booked or Closed
 * keeps that stage, so only its open calls are completed and the scheduler never calls it again.
 * Any other website lead goes back to its cadence.
 */
export function resolveStage(card: Pick<LeadCard, 'kind' | 'allowed_stages' | 'lead_stage'>): LeadStage {
  // A lead that came in by text shows as Inbound but is still a lead (lead_stage set): it goes back to its cadence.
  if (isInboundOnly(card)) return card.allowed_stages.includes('closed') ? 'closed' : 'booked';
  return card.lead_stage === 'booked' || card.lead_stage === 'closed' ? card.lead_stage : 'cadence';
}

/** An inbound caller with no lead behind the card (lead_stage is null only then). */
const isInboundOnly = (card: Pick<LeadCard, 'kind' | 'lead_stage'>) => card.kind === 'inbound' && card.lead_stage == null;

function resolveNotice(card: LeadCard): string {
  const stage = resolveStage(card);
  const target = statusMeta[stage].label;
  if (isInboundOnly(card)) return `Resolving marks this caller as handled and moves the case to ${target}.`;
  if (stage !== 'cadence') return `This lead is already ${target}. Resolving marks its open calls as handled and keeps it ${target}; no new outreach starts.`;
  return 'Unconfirmed results require staff review before another attempt. Resolving returns the lead to its cadence.';
}

async function fetchAttention(query: string, cursor: string | null, signal: AbortSignal): Promise<CardPage> {
  const params = new URLSearchParams(query);
  if (cursor) params.set('cursor', cursor);
  const response = await dashboardFetch(`/api/dashboard/cards?${params.toString()}`, { signal });
  if (!response.ok) throw new Error(`cards ${response.status}`);
  return response.json() as Promise<CardPage>;
}

/** Every Needs Attention case, paged; Resolve moves it out of the queue. */
export function ReviewQueue({ location, refreshKey, action }: { location: string | null; refreshKey: number; action: StageAction }) {
  const params = serializeLeadFilters({ ...DEFAULT_LEAD_FILTERS, preset: 'all', status: ['attention'], location });
  params.set('limit', String(PAGE_SIZE));
  const query = params.toString();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [resolving, setResolving] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const moreRequest = useRef<{ cursor: string; controller: AbortController } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAttention(query, null, controller.signal)
      .then((page) => setLoaded({ key: query, page }))
      .catch((error) => { if (error?.name !== 'AbortError') setLoaded({ key: query, error: true }); });
    return () => {
      controller.abort();
      moreRequest.current?.controller.abort();
      moreRequest.current = null;
    };
  }, [query, refreshKey]);

  const current = loaded?.key === query ? loaded : null;
  const page = current && 'page' in current ? current.page : null;
  const items = page?.items ?? [];
  const nextCursor = page?.next_cursor ?? null;
  const selected = items.find((card) => card.id === selectedId) ?? items[0];

  const loadMore = useCallback(() => {
    if (!nextCursor || moreRequest.current?.cursor === nextCursor) return;
    const controller = new AbortController();
    moreRequest.current = { cursor: nextCursor, controller };
    setLoadingMore(true);
    fetchAttention(query, nextCursor, controller.signal)
      .then((more) => setLoaded((state) => state?.key === query && 'page' in state && state.page.next_cursor === nextCursor
        ? { key: query, page: { ...more, items: [...state.page.items, ...more.items.filter((card) => !state.page.items.some((item) => item.id === card.id))] } }
        : state))
      .catch(() => { /* aborted, or the next scroll tries again */ })
      .finally(() => {
        if (moreRequest.current?.controller === controller) moreRequest.current = null;
        setLoadingMore(false);
      });
  }, [nextCursor, query]);

  const sentinelRef = useInfiniteScroll({ root: listRef, enabled: Boolean(nextCursor) && !loadingMore, onLoadMore: loadMore });

  function reviewNext() {
    if (!items.length) return;
    const index = Math.max(0, items.findIndex((card) => card.id === selected?.id));
    setSelectedId(items[(index + 1) % items.length].id);
  }

  async function resolveReview() {
    if (!selected || resolving) return;
    setResolving(true);
    try {
      const target = resolveStage(selected);
      if (await action(`leads/${selected.id}/stage`, 'POST', { stage: target }, `${selected.full_name} moved to ${statusMeta[target].label}.`)) {
        // Drop it now; the refresh that follows the action confirms it.
        setLoaded((state) => state && 'page' in state
          ? { ...state, page: { ...state.page, items: state.page.items.filter((card) => card.id !== selected.id), total: Math.max(0, state.page.total - 1) } }
          : state);
      }
    } finally { setResolving(false); }
  }

  const total = page?.total ?? 0;
  return <><PageTitle title="Review Queue" subtitle="Review uncertain outreach results before trying again." tools={<button className="primary" type="button" disabled={!items.length} onClick={reviewNext}>Review next</button>} />
    {!current ? <Panel title="Loading review queue"><SkeletonRows rows={4} /></Panel>
      : 'error' in current ? <Panel><Alert tone="warning">The review queue could not be loaded. Check the connection, then reload the page.</Alert></Panel>
        : !items.length ? <Panel><Empty title="Review queue is clear" body="There are no unresolved outreach items for this location." /></Panel>
          : <div className="two-col review-layout">
            <Panel title={`${total} ${total === 1 ? 'item needs' : 'items need'} attention`}>
              <div className="review-list" ref={listRef}>
                {items.map((card) => <button type="button" className={`review-item ${selected?.id === card.id ? 'selected' : ''}`} key={card.id} onClick={() => setSelectedId(card.id)}>
                  <StatusBadge stage="attention" /><strong>{card.full_name}</strong><span>{operationalMessage(card.review_reason)}</span><small>{clinicDateTime(card.last_activity_at)}</small>
                </button>)}
                <p className="review-list-end" ref={sentinelRef}>{nextCursor ? (loadingMore ? 'Loading more…' : 'Scroll for more') : `All ${total} shown`}</p>
              </div>
            </Panel>
            <Panel title={selected?.full_name ?? 'Review details'}>{selected && <>
              <dl className="detail-list">
                <div><dt>Reason</dt><dd>{operationalMessage(selected.review_reason)}</dd></div>
                <div><dt>Source</dt><dd><SourceChip kind={selected.kind} /></dd></div>
                <div><dt>Current status</dt><dd><StatusBadge stage="attention" /></dd></div>
                <div><dt>Safe next step</dt><dd>{selected.kind === 'inbound' ? 'Call the patient back, then resolve.' : 'Review the lead details before trying again.'}</dd></div>
              </dl>
              <Alert tone="warning">{resolveNotice(selected)}</Alert>
              <div className="review-actions">
                <Link className="secondary" href={`/leads/${selected.id}`}>Open case</Link>
                <button className="primary" type="button" disabled={resolving} onClick={resolveReview}>{resolving ? 'Resolving…' : 'Resolve review'}</button>
              </div>
            </>}</Panel>
          </div>}
  </>;
}
