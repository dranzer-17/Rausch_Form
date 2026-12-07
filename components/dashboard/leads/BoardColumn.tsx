'use client';

import { useRef, type DragEvent, type ReactNode } from 'react';
import type { LeadStage } from '../dashboard-data';
import { StatusGlyph, statusMeta } from '../ui';
import { useInfiniteScroll } from '../use-infinite-scroll';
import type { PagedColumn } from './use-paged-cards';

const SKELETON_COUNT = 3;

export function SkeletonCard() {
  return <div className="lead-card skeleton-card" aria-hidden="true">
    <span className="skeleton" style={{ width: '62%', height: 17 }} />
    <span className="skeleton" style={{ width: '45%', height: 14 }} />
    <span className="skeleton" style={{ width: '52%', height: 24 }} />
  </div>;
}

export function LoadingMore() {
  return <div className="load-row" role="status"><span className="spinner" aria-hidden="true" />Loading more…</div>;
}

/** 'Showing 50 of 214' while partly loaded, 'of 312 · last 30 days' when the smart default hides older cards. */
function headerNote(column: PagedColumn, allTimeTotal: number | null) {
  if (allTimeTotal !== null && allTimeTotal > column.total) return `of ${allTimeTotal} · last 30 days`;
  if (column.items.length && column.items.length < column.total) return `Showing ${column.items.length} of ${column.total}`;
  return null;
}

type BoardColumnProps = {
  stage: LeadStage;
  column: PagedColumn;
  /** All-time total under the smart default (booked/closed only), else null. */
  allTimeTotal: number | null;
  /** Highlights the column while a card that may move here is dragged over it. */
  dropTarget: boolean;
  dropHint: string | null;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onLoadMore: () => void;
  children: ReactNode;
};

/** A fixed-height board column: sticky header with the true total, own scroll, infinite loading. */
export function BoardColumn({ stage, column, allTimeTotal, dropTarget, dropHint, onDragOver, onDragLeave, onDrop, onLoadMore, children }: BoardColumnProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useInfiniteScroll({ root: scroller, enabled: !!column.next_cursor && !column.loadingMore && !column.error, onLoadMore });
  const note = column.hidden ? null : headerNote(column, allTimeTotal);
  const label = statusMeta[stage].label;

  return <article
    className={`pipeline-column ${stage} ${dropTarget ? 'drop-target' : ''} ${column.hidden ? 'is-hidden' : ''}`}
    aria-label={`${label}: ${column.hidden ? 'hidden by Status filter' : `${column.total} leads`}`}
    onDragOver={onDragOver}
    onDragLeave={onDragLeave}
    onDrop={onDrop}
  >
    <header>
      <StatusGlyph stage={stage} />
      <h2>{label}{note && <span className="column-note">{note}</span>}</h2>
      {!column.hidden && <small>{column.total}</small>}
    </header>
    <div className="lead-stack" ref={scroller}>
      {column.hidden ? <p className="column-placeholder">Hidden by Status filter</p> : <>
        {column.items.length ? children : <p className="column-placeholder">No leads here</p>}
        {dropHint && <p className="drop-hint">{dropHint}</p>}
        {column.items.length > 0 && <>
          <div ref={sentinel} className="scroll-sentinel" aria-hidden="true" />
          {column.loadingMore && <>{Array.from({ length: SKELETON_COUNT }, (_, index) => <SkeletonCard key={index} />)}<LoadingMore /></>}
          {column.error && <p className="load-error">Could not load more. <button type="button" className="text-button" onClick={onLoadMore}>Try again</button></p>}
          {!column.next_cursor && <div className="end-row">All {column.total} shown</div>}
        </>}
      </>}
    </div>
  </article>;
}
