'use client';

import { useEffect, useState } from 'react';
import Link from '../nav';
import type { CardPage, LeadCard } from '../dashboard-data';
import { dashboardFetch } from '../dashboard-client';
import { Empty, Panel, StatusBadge } from '../ui';
import { DataTable, ForwardIcon, SkeletonRows, stamp } from '../page-parts';
import { DEFAULT_LEAD_FILTERS, serializeLeadFilters } from '../../../lib/lead-filters';

const ROWS = 5;

type Loaded = { key: string; items: LeadCard[] } | { key: string; error: true };

/** Open cases (New, In Cadence, Needs Attention), most recent activity first. */
export function TodaysWork({ location, refreshKey }: { location: string | null; refreshKey: number }) {
  const params = serializeLeadFilters({ ...DEFAULT_LEAD_FILTERS, preset: 'all', status: ['new', 'cadence', 'attention'], location });
  params.set('limit', String(ROWS));
  const query = params.toString();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    dashboardFetch(`/api/dashboard/cards?${query}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<CardPage> : Promise.reject(new Error(`cards ${response.status}`)))
      .then((page) => setLoaded({ key: query, items: page.items }))
      .catch((error) => { if (error?.name !== 'AbortError') setLoaded({ key: query, error: true }); });
    return () => controller.abort();
  }, [query, refreshKey]);

  // A location change shows the skeleton; a background refresh keeps the rows on screen.
  const current = loaded?.key === query ? loaded : null;
  return <Panel title="Today’s Work">
    {!current ? <SkeletonRows rows={ROWS} />
      : 'error' in current ? <Empty title="Today’s work could not be loaded" body="Check the connection, then reload the page." />
        : current.items.length ? <DataTable heads={['Lead', 'Status', 'Next step', 'Due', 'Action']}>{current.items.map((lead) => <tr key={lead.id}>
          <td><Link href={`/leads/${lead.id}`}>{lead.full_name}</Link><small>{lead.display_id}</small></td>
          <td><StatusBadge stage={lead.stage} paused={lead.cadence_state === 'paused'} /></td>
          <td>{lead.next_step ?? '—'}</td>
          <td>{stamp(lead.next_scheduled_for)}</td>
          <td><Link className="text-action" href={`/leads/${lead.id}`}>Open <ForwardIcon /></Link></td>
        </tr>)}</DataTable>
          : <Empty title="Today’s work is clear" body="There are no active leads waiting for outreach." />}
  </Panel>;
}
