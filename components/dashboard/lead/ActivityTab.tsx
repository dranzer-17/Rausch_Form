'use client';

import { useMemo, useState } from 'react';
import Link from '../nav';
import type { LeadDetail, TimelineEntry } from '../dashboard-data';
import { clinicDateTime, leadSource } from '../display';
import { Empty, Panel } from '../ui';
import { filterTimeline, latestActivity, TIMELINE_FILTERS, timelineCounts, type TimelineFilter } from './lead-format';
import './lead.css';

const CATEGORY_TAG: Record<TimelineEntry['category'], string> = {
  lead: 'Lead', calls: 'Call', texts: 'Text', bookings: 'Booking', staff: 'Staff',
};
const CATEGORY_MARK: Record<TimelineEntry['category'], string> = {
  lead: 'L', calls: 'C', texts: 'T', bookings: 'B', staff: 'S',
};

type TimelineTag = { label: string; tone: 'success' | 'warning' | 'danger' | 'muted' };

/** Booking rows say what happened to the visit; a red tone there means cancelled, not failed. */
const BOOKING_TAG: Partial<Record<TimelineEntry['tone'], TimelineTag>> = {
  success: { label: 'Booked', tone: 'success' },
  warning: { label: 'Rescheduled', tone: 'warning' },
  danger: { label: 'Cancelled', tone: 'danger' },
};

/** A text that did not go out is the only thing shown as 'Failed'. */
function isFailedText(entry: TimelineEntry) {
  return entry.category === 'texts' && entry.tone === 'danger';
}

function entryTag(entry: TimelineEntry): TimelineTag {
  if (isFailedText(entry)) return { label: 'Failed', tone: 'danger' };
  if (entry.category === 'bookings') return BOOKING_TAG[entry.tone] ?? { label: CATEGORY_TAG.bookings, tone: 'muted' };
  if (entry.category === 'calls' && entry.tone === 'success') return { label: 'Booked', tone: 'success' };
  return { label: CATEGORY_TAG[entry.category], tone: 'muted' };
}

function TimelineRow({ entry }: { entry: TimelineEntry }) {
  const tag = entryTag(entry);
  const mark = isFailedText(entry) ? '!' : CATEGORY_MARK[entry.category];
  return <li className={`timeline-row ${entry.category} tone-${entry.tone}`}>
    <span className="timeline-dot" aria-hidden="true">{mark}</span>
    <div>
      <p className="timeline-title"><b>{entry.title}</b><span className={`timeline-tag ${tag.tone}`}>{tag.label}</span></p>
      <p className="timeline-detail" title={entry.detail ?? undefined}>{entry.actor}{entry.detail && ` · ${entry.detail}`}</p>
      {entry.link && <Link className="timeline-link" href={entry.link.href}>{entry.link.label} <span aria-hidden="true">→</span></Link>}
    </div>
    <time dateTime={entry.occurred_at}>{clinicDateTime(entry.occurred_at)}</time>
  </li>;
}

/** Activity tab: one timeline of everything that happened to the lead, filterable by kind. */
export function ActivityTab({ detail }: { detail: LeadDetail }) {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [query, setQuery] = useState('');
  const counts = useMemo(() => timelineCounts(detail.timeline), [detail.timeline]);
  const entries = useMemo(() => filterTimeline(detail.timeline, filter, query), [detail.timeline, filter, query]);
  const lead = detail.lead;
  const source = leadSource(lead.source);
  const lastUpdated = latestActivity(detail.timeline) ?? (lead.last_contacted_at as string | null | undefined) ?? null;
  const filtered = filter !== 'all' || query.trim() !== '';

  return <div className="activity-layout">
    <Panel>
      <header className="activity-panel-header">
        <div><h2>Activity timeline</h2><p>Everything that happened to this lead: AI calls, texts, bookings and staff changes. Newest last.</p></div>
        <label className="activity-search"><span aria-hidden="true">⌕</span><input aria-label="Search activity" placeholder="Search activity" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      </header>
      <div className="timeline-chips" role="group" aria-label="Filter activity">
        {TIMELINE_FILTERS.map(({ key, label }) => <button type="button" key={key} className={filter === key ? 'on' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}<i>{counts[key]}</i></button>)}
      </div>
      {entries.length
        ? <ol className="timeline-list">{entries.map((entry) => <TimelineRow entry={entry} key={entry.id} />)}</ol>
        : <Empty title={filtered ? 'No matching activity' : 'No activity yet'} body={filtered ? 'Try another filter or search term.' : 'Calls, texts and bookings for this lead will appear here.'} />}
    </Panel>
    <aside className="stack activity-aside">
      <Panel title="Record details">
        <dl className="detail-list">
          <div><dt>Current owner</dt><dd>{String(lead.owner ?? 'Unassigned')}</dd></div>
          <div><dt>Created</dt><dd>{clinicDateTime(lead.created_at)}</dd></div>
          <div><dt>Source</dt><dd>{source.label}</dd></div>
          {source.campaign && <div><dt>Campaign</dt><dd>{source.campaign}</dd></div>}
          <div><dt>Last updated</dt><dd>{lastUpdated ? clinicDateTime(lastUpdated) : 'No activity yet'}</dd></div>
        </dl>
      </Panel>
      <Panel title="About this timeline"><p className="muted">One place for the whole story: AI calls, texts, bookings and staff changes. Use the chips to filter.</p></Panel>
    </aside>
  </div>;
}
