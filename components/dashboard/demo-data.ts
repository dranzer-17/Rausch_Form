import { emptySnapshot, type CadenceVersion, type Snapshot } from './dashboard-data.ts';

// Local preview store for the pages that have no Rausch backend yet: the cadence
// studio, SMS templates and the scripted assistant. Leads, calls, texts and
// appointments are live data only and never come from here.

export const DEMO_STORAGE_KEY = 'perform-demo-v2';
const OLD_DEMO_KEYS = ['perform-demo-v1']; // held the 36 fictional leads; removed on load
type Row = Record<string, unknown>;
export type DemoStore = { version: 1; snapshot: Snapshot; versions: CadenceVersion[]; nextId: number };
const json = (value: unknown, status = 200) => Response.json(value, { status });

export function refreshDemoSnapshot(store: DemoStore): Snapshot {
  const active = store.versions.find((version) => version.status === 'active');
  const templates = store.snapshot.templates.filter((template) => template.cadence_step_id == null);
  templates.push(...(active?.steps ?? []).filter((step) => step.channel === 'sms').map((step) => ({
    id: 'cadence-' + step.id, name: step.description, body: step.sms_body,
    cadence_step_id: step.id, cadence_version_id: active?.id, version_name: active?.name,
    day_offset: step.day_offset, is_active: step.is_active, deletable: false,
  })));
  store.snapshot = { ...store.snapshot, templates,
    cadence: (active?.steps ?? []).map((step) => ({ ...step })), generated_at: new Date().toISOString(),
  };
  return store.snapshot;
}

export function createDemoStore(reference = new Date()): DemoStore {
  // Anchor presentation slots to the viewer's current date, then label clinic times explicitly.
  const day = reference.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const now = new Date(day + 'T16:00:00Z');
  const at = now.toISOString();
  const version: CadenceVersion = { id: 1, practice_id: 1, lead_id: null, scope: 'global', version_number: 1, name: 'Perform referral outreach', status: 'active', source_version_id: null, activated_at: at, deleted_at: null, created_at: at, updated_at: at, steps: [
    [0, 'call', 'Initial scheduling call'], [0, 'sms', 'Welcome message'], [1, 'call', 'Follow-up call'], [2, 'sms', 'Appointment reminder'], [4, 'call', 'Scheduling check-in'], [5, 'sms', 'Follow-up message'], [7, 'call', 'Final scheduling call'], [8, 'sms', 'Final follow-up'],
  ].map(([day, channel, description], index) => ({ id: index + 1, step_order: index, day_offset: Number(day), channel: channel as 'call' | 'sms', description: `Day ${day}: ${description}`, is_active: true, sms_body: channel === 'sms' ? 'Hi {{first_name}}, this is the Perform demo team following up on your referral. Let us know a convenient time to connect. Reply STOP to opt out.' : null })) };
  const store: DemoStore = { version: 1, versions: [version], nextId: 100, snapshot: { ...emptySnapshot, system: {}, templates: [
    { id: 1, name: 'Referral welcome', body: 'Hi {{first_name}}, welcome to our Perform demo practice! We received your referral. When is a good time to discuss scheduling?', is_active: true, deletable: true },
    { id: 2, name: 'Appointment follow-up', body: 'Hi {{first_name}}, your demo appointment at {{location}} is confirmed. Please let us know if you need to reschedule.', is_active: true, deletable: true },
    { id: 3, name: 'Friendly check-in', body: 'Hi {{first_name}}, just checking in from the Perform demo team. We are here whenever you are ready to take the next step.', is_active: true, deletable: true },
  ] } };
  refreshDemoSnapshot(store);
  return store;
}

function assistantAnswer(body: Row): string {
  const messages = Array.isArray(body.messages) ? body.messages as Row[] : [];
  const question = String(messages.at(-1)?.content ?? '').toLowerCase();
  let answer: string;
  if (/attention|review/.test(question)) answer = 'The **Needs Attention** column contains referrals waiting for staff review. Open **Review Queue**, inspect the reason, and select **Resolve review** to return the lead to the cadence.';
  else if (/sms|text|booking link/.test(question)) answer = 'Open a lead and choose **Conversations → SMS** to see every text the system sent, with its delivery result. Replying from the dashboard arrives with two-way SMS.';
  else answer = 'This Perform dashboard tracks referrals from **New** through **In Cadence**, **Needs Attention**, **Booked**, and **Closed**. Use the Leads board to move a referral, open its workspace to review calls, texts and visits, or use Administration to preview an eight-step outreach cadence.';
  return `**Preview assistant · scripted response**\n\n${answer}\n\nScripted preview reply. No external AI service is connected.`;
}

export async function handleDemoRequest(store: DemoStore, url: string, options: RequestInit = {}): Promise<Response> {
  if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const parsed = new URL(url, 'http://localhost');
  if (parsed.origin !== 'http://localhost' || !parsed.pathname.startsWith('/api/dashboard/')) return json({ detail: 'Only local demo requests are supported.' }, 400);
  const path = parsed.pathname.slice('/api/dashboard/'.length).split('/');
  const method = options.method ?? 'GET';
  let body: Row = {};
  try { body = options.body ? JSON.parse(String(options.body)) : {}; } catch { return json({ detail: 'Invalid demo request.' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ detail: 'Invalid demo request.' }, 400);
  if (path[0] === 'snapshot' && method === 'GET') return json(refreshDemoSnapshot(store));
  if (path[0] === 'assistant' && method === 'POST') return new Response(`event: delta\ndata: ${JSON.stringify({ content: assistantAnswer(body) })}\n\nevent: done\ndata: {}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  if (path[0] === 'leads' || path[0] === 'review') return json({ detail: 'Lead not found.' }, 404);
  if (path[0] === 'cadence-versions') {
    if (method === 'GET') return json({ versions: store.versions });
    const selected = store.versions.find((version) => version.id === Number(path[1] ?? body.source_version_id));
    if (!selected) return json({ detail: 'Demo cadence not found.' }, 404);
    if (method === 'POST' && !path[1]) {
      const draft = { ...structuredClone(selected), id: store.nextId++, version_number: Math.max(...store.versions.map((version) => version.version_number)) + 1, name: `${selected.name} — draft`, status: 'draft' as const, source_version_id: selected.id, deleted_at: null, activated_at: null };
      draft.steps = draft.steps.map((step) => ({ ...step, id: store.nextId++ }));
      store.versions.push(draft); return json(draft, 201);
    }
    if (path[2] === 'activate' && method === 'POST') {
      if (selected.status === 'deleted' || !selected.steps.some((step) => step.is_active)) return json({ detail: 'Activate a valid demo version.' }, 400);
      store.versions.forEach((version) => { if (version.status === 'active') version.status = 'archived'; });
      selected.status = 'active'; selected.activated_at = new Date().toISOString();
    } else if (path[2] === 'permanent' && method === 'DELETE' && selected.status === 'deleted') {
      store.versions = store.versions.filter((version) => version.id !== selected.id); return json({ status: 'permanently_deleted' });
    } else if (method === 'DELETE' && selected.status !== 'active') { selected.status = 'deleted'; selected.deleted_at = new Date().toISOString(); }
    else if ((method === 'PATCH' && path[2] === 'name') || (method === 'PUT' && selected.status === 'draft')) {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120) return json({ detail: 'Enter a version name.' }, 400);
      if (method === 'PUT') {
        if (!Array.isArray(body.steps) || !body.steps.length || body.steps.some((step: Row) => !step || !Number.isInteger(step.day_offset) || Number(step.day_offset) < 0 || Number(step.day_offset) > 365 || !['call', 'sms'].includes(String(step.channel)) || !String(step.description ?? '').trim() || (step.channel === 'sms' && !String(step.sms_body ?? '').trim()))) return json({ detail: 'Check the demo cadence steps.' }, 400);
        selected.steps = body.steps.map((step: Row, index) => ({ id: store.nextId++, step_order: index, day_offset: Number(step.day_offset), channel: step.channel as 'call' | 'sms', description: String(step.description), is_active: Boolean(step.is_active), sms_body: step.channel === 'sms' ? String(step.sms_body) : null }));
      }
      selected.name = body.name.trim();
    } else return json({ detail: 'This cadence change is not available.' }, 400);
    refreshDemoSnapshot(store); return json(selected);
  }
  if (path[0] === 'cadence-steps' && method === 'PATCH') {
    const step = store.versions.flatMap((version) => version.steps).find((step) => step.id === Number(path[1]));
    if (!step || typeof body.is_active !== 'boolean') return json({ detail: 'Demo step not found.' }, 400);
    step.is_active = body.is_active; return json(step);
  }
  if (path[0] === 'message-templates') {
    const templates = store.snapshot.templates;
    const template = templates.find((item) => String(item.id) === path[1]);
    if (method === 'DELETE' && template?.deletable) { store.snapshot.templates = templates.filter((item) => item !== template); return json({ status: 'permanently_deleted' }); }
    if (!['POST', 'PATCH'].includes(method) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120 || typeof body.body !== 'string' || !body.body.trim() || body.body.length > 1600) return json({ detail: 'Enter a template name and message.' }, 400);
    if (method === 'POST' && !path[1]) { const item = { id: store.nextId++, name: body.name.trim(), body: body.body.trim(), is_active: true, deletable: true }; templates.push(item); return json(item, 201); }
    if (!template?.deletable) return json({ detail: 'Demo template not found.' }, 404);
    Object.assign(template, { name: body.name.trim(), body: body.body.trim() }); return json(template);
  }
  return json({ detail: 'Demo route not found.' }, 404);
}

let browserStore: DemoStore | undefined;
export async function demoFetch(url: string, options?: RequestInit): Promise<Response> {
  if (!browserStore) {
    try { if (typeof window !== 'undefined') for (const key of OLD_DEMO_KEYS) localStorage.removeItem(key); } catch { /* storage unavailable */ }
    try {
      const stored = JSON.parse(typeof window === 'undefined' ? 'null' : localStorage.getItem(DEMO_STORAGE_KEY) ?? 'null') as DemoStore | null;
      if (stored?.version === 1 && stored.snapshot && Array.isArray(stored.versions) && Number.isInteger(stored.nextId)) {
        // Only the demo templates are kept; anything else an older store held (it once held fictional leads) is dropped.
        const templates = Array.isArray(stored.snapshot.templates) ? stored.snapshot.templates : [];
        browserStore = { version: 1, snapshot: { ...emptySnapshot, system: {}, templates }, versions: stored.versions, nextId: stored.nextId };
        refreshDemoSnapshot(browserStore);
      }
    } catch { /* Invalid or unavailable browser storage starts a fresh demo. */ }
    browserStore ??= createDemoStore();
  }
  const response = await handleDemoRequest(browserStore, url, options);
  if (typeof window !== 'undefined' && response.ok && options?.method && options.method !== 'GET') {
    try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(browserStore)); } catch { /* Demo remains usable in memory when storage is full or disabled. */ }
  }
  return response;
}
