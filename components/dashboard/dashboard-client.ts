import type { Snapshot } from './dashboard-data.ts';
import { demoFetch } from './demo-data.ts';

// Hybrid data source for the Rausch CRM.
// REAL (Postgres via /api/crm): leads, inbound calls, appointments, clinics, clinicians, lead workspace,
//   paged board / list cards and the Calls page, stage moves (board drag / review resolve via leads/<id>/stage) and Add Lead.
// DEMO (local preview data): cadence editor, message templates, outreach assistant,
//   administration — these have no Rausch backend yet.

/** What /api/crm/snapshot returns (lib/crm.ts LiveSnapshot); the rest of Snapshot is demo-only. */
type LiveSnapshot = Omit<Snapshot, 'cadence' | 'templates' | 'providers'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDemoId = (id: string) => id.startsWith('00000000-0000-4000-8000-');

function real(url: string, options?: RequestInit) {
  return fetch(url, { ...options, cache: 'no-store', credentials: 'same-origin' });
}

// Last body + ETag per live GET url (query string included). The server answers 304 (no body)
// when nothing changed. Paged lists create a new url per filter and cursor, so the cache keeps
// only the most recently used urls (Map order = use order).
const LIVE_CACHE_LIMIT = 50;
const lastLive = new Map<string, { etag: string; body: unknown }>();

function remember(url: string, entry: { etag: string; body: unknown }) {
  lastLive.delete(url);
  lastLive.set(url, entry);
  while (lastLive.size > LIVE_CACHE_LIMIT) lastLive.delete(lastLive.keys().next().value as string);
}

async function realGet(url: string, signal?: AbortSignal | null): Promise<Response> {
  const cached = lastLive.get(url);
  const response = await real(url, { signal, headers: cached ? { 'If-None-Match': cached.etag } : undefined });
  if (response.status === 304 && cached) { remember(url, cached); return Response.json(cached.body); }
  if (!response.ok) return response;
  const body: unknown = await response.json();
  const etag = response.headers.get('ETag');
  if (etag) remember(url, { etag, body }); else lastLive.delete(url);
  return Response.json(body);
}

/** Read-only live lists, passed through with their query string: /api/dashboard/<name>?… -> /api/crm/<name>?… */
const PAGED_LISTS: ReadonlySet<string> = new Set(['board', 'cards', 'calls']);

export async function dashboardFetch(url: string, options?: RequestInit): Promise<Response> {
  const method = (options?.method ?? 'GET').toUpperCase();
  const path = url.replace(/^\/api\/dashboard\/?/, '').split('?')[0].split('/').filter(Boolean);

  if (path[0] === 'snapshot' && method === 'GET') {
    const [liveResponse, demoResponse] = await Promise.all([realGet('/api/crm/snapshot', options?.signal), demoFetch(url, options)]);
    if (!liveResponse.ok) return liveResponse;
    const [live, demo] = await Promise.all([liveResponse.json() as Promise<LiveSnapshot>, demoResponse.json() as Promise<Snapshot>]);
    // Live data wins for every key it has (counts, stats, appointments, clinics, clinicians, metrics);
    // only the three demo-only studios come from the local demo store.
    const merged: Snapshot = { ...live, cadence: demo.cadence, templates: demo.templates, providers: demo.providers };
    return Response.json(merged);
  }

  if (path.length === 1 && PAGED_LISTS.has(path[0]) && method === 'GET') {
    const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    return realGet(`/api/crm/${path[0]}${query}`, options?.signal);
  }

  if (path[0] === 'leads' && path.length === 1 && method === 'POST') {
    return real('/api/crm/leads', options);
  }

  const leadId = path[0] === 'leads' ? path[1] : undefined;
  if (leadId && UUID.test(leadId) && !isDemoId(leadId)) {
    if (path.length === 2 && method === 'GET') return realGet(`/api/crm/leads/${leadId}`, options?.signal);
    if (path.length === 3 && path[2] === 'stage' && method === 'POST') {
      return real(`/api/crm/leads/${leadId}/stage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: options?.body });
    }
    return Response.json({ detail: 'This action is not connected for live Rausch leads yet.' }, { status: 409 });
  }

  return demoFetch(url, options);
}
