import type { RefCallback, RefObject } from 'react';
import Link from '../nav';
import type { CallRow } from '../dashboard-data';
import { CLINIC_TZ } from '../display';
import { SourceChip } from '../leads/CallerChips';
import { OutcomeChip } from '../lead/OutcomeChip';
import { callClock } from '../lead/lead-format';
import { formatPhone, Skeleton } from '../page-parts';

const HEADS = ['Time', 'Caller', 'Direction', 'Outcome', 'Duration', 'Clinic', 'Transcript', ''];

/** 'Dec 6, 9:28 AM' in clinic time; the PT label sits under it. */
function callTime(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: CLINIC_TZ });
}

function CallTableRow({ call }: { call: CallRow }) {
  const time = callTime(call.started_at);
  const caller = call.caller_name?.trim() || 'Unknown caller';
  const caseHref = call.case_id ? `/leads/${call.case_id}` : null;
  return <tr>
    <td>{time ? <><strong>{time}</strong><small>PT</small></> : <span className="muted">Time not recorded</span>}</td>
    <td><strong>{caller}</strong>{call.caller_phone && <small>{formatPhone(call.caller_phone)}</small>}</td>
    <td><SourceChip kind={call.direction} /></td>
    <td><OutcomeChip outcome={call.outcome} label={call.outcome_label} /></td>
    <td>{callClock(call.duration_seconds)}</td>
    <td>{call.location ?? '—'}</td>
    <td>{call.transcript_href && call.has_transcript
      ? <Link className="text-action" href={call.transcript_href}>View transcript</Link>
      : <span className="muted">No transcript</span>}</td>
    <td>{caseHref && <Link className="row-link" href={caseHref} aria-label={`Open the case for ${caller}`}>→</Link>}</td>
  </tr>;
}

function SkeletonCallRows({ rows }: { rows: number }) {
  return <>{Array.from({ length: rows }).map((_, index) => <tr key={index} aria-hidden="true">
    <td><Skeleton w="96px" /></td><td><Skeleton w="120px" /></td><td><Skeleton w="84px" h={22} /></td><td><Skeleton w="84px" h={22} /></td>
    <td><Skeleton w="36px" /></td><td><Skeleton w="90px" /></td><td><Skeleton w="100px" /></td><td />
  </tr>)}</>;
}

export type CallsTableProps = {
  items: CallRow[];
  total: number;
  /** First page in flight: skeleton rows instead of the table body. */
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  sentinelRef: RefCallback<HTMLElement>;
};

/** One row per call, newest first; the next page loads when the footer scrolls into view. */
export function CallsTable({ items, total, loading, loadingMore, hasMore, scrollRef, sentinelRef }: CallsTableProps) {
  return <section className="panel calls-panel">
    <div className="table-scroll calls-scroll" ref={scrollRef}>
      <table className="calls-table">
        <thead><tr>{HEADS.map((head, index) => <th key={`${head}-${index}`}>{head}</th>)}</tr></thead>
        <tbody>{loading ? <SkeletonCallRows rows={6} /> : items.map((call) => <CallTableRow call={call} key={`${call.direction}-${call.id}`} />)}
          {!loading && loadingMore && <SkeletonCallRows rows={2} />}</tbody>
      </table>
      {!loading && hasMore && <div className="calls-sentinel" ref={sentinelRef} aria-hidden="true" />}
    </div>
    {!loading && <footer className="calls-footer">
      {hasMore ? <>
        <span>Showing <strong>{items.length}</strong> of {total}</span>
        <span className="calls-loading" role="status">{loadingMore && <i aria-hidden="true" />}{loadingMore ? 'Loading more…' : 'Scroll for more'}</span>
      </> : items.length > 0 && <span className="calls-end">All {total} shown</span>}
    </footer>}
  </section>;
}
