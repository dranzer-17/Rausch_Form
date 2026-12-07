'use client';

import { DragEvent, FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react';
import Link, { withBase } from './nav';
import type { CardPage, LeadCard, LeadDetail } from './dashboard-data';
import { dashboardFetch } from './dashboard-client';
import { PreviewBadge } from './PreviewBadge';
import { statusMeta } from './ui';
export const MAX_LEADS = 3;
const LEAD_MIME = 'application/x-perform-lead';
const LEAD_NAME_MIME = 'application/x-perform-lead-name';
const CHATS_KEY = 'perform-assistant-chats';
const PICKER_LIMIT = 8;
const PICKER_DEBOUNCE_MS = 250;

export type ChatMessage = { role: 'user' | 'assistant'; content: string; error?: boolean };
/** leadNames keeps each loaded lead's name in the chat, so no lead list is needed to show it. */
export type Chat = { id: string; title: string; leadIds: string[]; leadNames: Record<string, string>; messages: ChatMessage[]; updated: number };
/** A lead loaded into a chat: just what the chips and links need. */
export type ChatLead = { id: string; full_name: string };

/** Pass the name too when the card has it; without it the chat looks the name up once. */
export function setLeadDragData(event: DragEvent, leadId: string, fullName?: string) {
  event.dataTransfer.setData(LEAD_MIME, leadId);
  if (fullName) event.dataTransfer.setData(LEAD_NAME_MIME, fullName);
  event.dataTransfer.effectAllowed = 'copyMove';
}
function leadFromDrag(event: DragEvent): { id: string; name: string | null } | null {
  const id = event.dataTransfer.getData(LEAD_MIME);
  return id ? { id, name: event.dataTransfer.getData(LEAD_NAME_MIME) || null } : null;
}
export function isLeadDrag(event: DragEvent) {
  return Array.from(event.dataTransfer.types).includes(LEAD_MIME);
}

// Stamps updated outside any component so render stays pure.
export function touch(chat: Chat, patch: Partial<Chat> = {}): Chat {
  return { ...chat, ...patch, updated: Date.now() };
}

export function newChat(): Chat {
  return { id: crypto.randomUUID(), title: 'New chat', leadIds: [], leadNames: {}, messages: [], updated: Date.now() };
}

/** Adds a lead to a chat, unless it is already there or the chat is full. */
export function withLead(chat: Chat, lead: ChatLead): Chat {
  if (chat.leadIds.includes(lead.id) || chat.leadIds.length >= MAX_LEADS) return chat;
  return touch(chat, { leadIds: [...chat.leadIds, lead.id], leadNames: { ...chat.leadNames, [lead.id]: lead.full_name } });
}

/** The lead's name from its record; 'Lead' when it cannot be read. */
async function fetchLeadName(id: string): Promise<string> {
  try {
    const response = await dashboardFetch(`/api/dashboard/leads/${id}`);
    if (!response.ok) return 'Lead';
    return ((await response.json()) as LeadDetail).lead.full_name || 'Lead';
  } catch { return 'Lead'; }
}

/** The dragged lead with its name: from the drag itself, else looked up. */
async function draggedLead(event: DragEvent): Promise<ChatLead | null> {
  const dragged = leadFromDrag(event);
  if (!dragged) return null;
  return { id: dragged.id, full_name: dragged.name ?? await fetchLeadName(dragged.id) };
}

export function loadChats(): Chat[] {
  try {
    // Chats saved before leadNames existed get an empty map; their chips read 'Lead'.
    const stored = JSON.parse(localStorage.getItem(CHATS_KEY) ?? '[]') as Array<Omit<Chat, 'leadNames'> & { leadNames?: Record<string, string> }>;
    return stored.map((chat) => ({ ...chat, leadNames: chat.leadNames ?? {} }));
  } catch { return []; }
}
export function saveChats(chats: Chat[]) {
  try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 50))); } catch { /* storage unavailable */ }
}
export async function askAssistant(
  messages: ChatMessage[], leadIds: string[], currentPath: string, onDelta: (text: string) => void, signal?: AbortSignal,
): Promise<void> {
  const response = await dashboardFetch('/api/dashboard/assistant/stream', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: messages.slice(-12).map(({ role, content }) => ({ role, content })), lead_ids: leadIds, current_path: currentPath }),
  });
  if (!response.ok || !response.body) {
    throw new Error(response.status === 401
      ? 'Your session has expired. Sign in again.'
      : response.status === 429
        ? 'The assistant is busy. Please wait a moment and try again.'
        : 'The assistant is temporarily unavailable. Please try again.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, index); buffer = buffer.slice(index + 2);
      const event = frame.match(/^event: (\w+)/m)?.[1];
      const data = frame.match(/^data: (.*)$/m)?.[1];
      if (event === 'delta' && data) onDelta((JSON.parse(data) as { content: string }).content);
      if (event === 'error') throw new Error('The assistant stopped before finishing. Try again.');
    }
  }
}

const APP_PROMPTS = ['How does the outreach cadence work on this dashboard?', 'What does the Needs Attention column on the Leads page mean?', 'How do I resend a booking link?'];
const LEAD_PROMPTS = ['Which step is this lead on and when does the cadence end?', 'What did they say on the last answered call?', 'Did the booking link text deliver?'];

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
function inline(text: string, key: number): ReactNode {
  const parts = text.split(INLINE).filter(Boolean);
  return <span key={key}>{parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  })}</span>;
}

export function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((item, index) => <li key={index}>{inline(item, index)}</li>);
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const number = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || number) {
      const ordered = Boolean(number);
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push((bullet ?? number)![1]);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = line.match(/^#{1,3}\s+(.*)$/);
    blocks.push(heading
      ? <strong key={blocks.length} className="rt-heading">{inline(heading[1], 0)}</strong>
      : <p key={blocks.length}>{inline(line, 0)}</p>);
  }
  flush();
  return <>{blocks}</>;
}

function SparkIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 17l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></svg>;
}
function ControlIcon({ name }: { name: 'plus' | 'external' | 'close' | 'stop' | 'send' }) {
  const path = name === 'plus' ? <path d="M12 5v14M5 12h14" />
    : name === 'external' ? <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6H5V6h6" /></>
    : name === 'close' ? <path d="m6 6 12 12M18 6 6 18" />
    : name === 'stop' ? <rect x="7" y="7" width="10" height="10" rx="1" />
    : <path d="m5 12 14-7-4 14-3-6zM12 13l7-8" />;
  return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;
}

export function AssistantChat({ chat, currentPath, onChange, compact = false, header }: {
  chat: Chat; currentPath: string; onChange: (chat: Chat) => void; compact?: boolean; header?: ReactNode;
}) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const loaded: ChatLead[] = chat.leadIds.map((id) => ({ id, full_name: chat.leadNames[id] ?? 'Lead' }));

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [chat.messages]);
  useEffect(() => () => abort.current?.abort(), []);

  function removeLead(id: string) {
    const leadNames = { ...chat.leadNames };
    delete leadNames[id];
    onChange(touch(chat, { leadIds: chat.leadIds.filter((item) => item !== id), leadNames, messages: [] }));
  }

  async function send(question: string) {
    const content = question.trim();
    if (!content || busy) return;
    setDraft('');
    setBusy(true);
    const history: ChatMessage[] = [...chat.messages, { role: 'user', content }];
    let current: Chat = touch(chat, { messages: [...history, { role: 'assistant', content: '' }], title: chat.messages.length ? chat.title : content.slice(0, 60) });
    onChange(current);
    abort.current = new AbortController();
    try {
      await askAssistant(history, chat.leadIds, currentPath, (text) => {
        const messages = current.messages.slice();
        messages[messages.length - 1] = { role: 'assistant', content: messages[messages.length - 1].content + text };
        current = { ...current, messages };
        onChange(current);
      }, abort.current.signal);
      if (!current.messages[current.messages.length - 1].content) throw new Error('No answer came back. Try again.');
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      const messages = current.messages.slice();
      messages[messages.length - 1] = { role: 'assistant', content: (error as Error).message, error: true };
      onChange({ ...current, messages });
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent) { event.preventDefault(); void send(draft); }
  function key(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(draft); } }
  async function drop(event: DragEvent) {
    event.preventDefault(); setOver(false);
    const lead = await draggedLead(event);
    if (lead) onChange(withLead(chat, lead));
  }

  const prompts = chat.leadIds.length ? LEAD_PROMPTS : APP_PROMPTS;
  const full = chat.leadIds.length >= MAX_LEADS;
  return <div className={`assistant-chat ${compact ? 'compact' : ''} ${over ? 'is-over' : ''}`} onDragOver={(event) => { if (isLeadDrag(event)) { event.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop}>
    {header}
    <div className="assistant-leads" aria-label="Loaded leads">
      {loaded.map((lead) => <span className="assistant-lead" key={lead.id}><Link href={`/leads/${lead.id}`} target={compact ? undefined : '_blank'}>{lead.full_name}</Link><button type="button" aria-label={`Remove ${lead.full_name}`} onClick={() => removeLead(lead.id)}><ControlIcon name="close" /></button></span>)}
      {!full && <span className="assistant-dropzone">{over ? 'Drop to load this lead' : loaded.length ? `Drag another lead here (${loaded.length} of ${MAX_LEADS})` : 'Drag a lead card here to ask about it'}</span>}
    </div>
    <div className="assistant-messages" ref={scroller}>
      {!chat.messages.length && <div className="assistant-empty">
        <p>{chat.leadIds.length ? `Ask anything about ${loaded.map((lead) => lead.full_name).join(', ')}.` : 'No lead loaded, so I can answer questions about how the dashboard works. Drag a lead in to ask about a patient.'}</p>
        <div className="assistant-prompts">{prompts.map((prompt) => <button type="button" key={prompt} onClick={() => void send(prompt)}>{prompt}</button>)}</div>
      </div>}
      {chat.messages.map((message, index) => <div className={`assistant-message ${message.role} ${message.error ? 'error' : ''}`} key={index}>
        {message.content ? (message.role === 'assistant' && !message.error ? <RichText text={message.content} /> : message.content) : (busy && index === chat.messages.length - 1 ? <span className="assistant-typing"><i /><i /><i /></span> : '')}
        {message.role === 'assistant' && message.content && !message.error && chat.leadIds.length > 0 && index === chat.messages.length - 1 && !busy && <div className="assistant-links">{loaded.map((lead) => <Link key={lead.id} href={`/leads/${lead.id}/conversations/calls`} target={compact ? undefined : '_blank'}>Open {lead.full_name.split(' ')[0]}&rsquo;s transcripts →</Link>)}</div>}
      </div>)}
    </div>
    <form className="assistant-composer" onSubmit={submit}>
      <label className="sr-only" htmlFor={`assistant-input-${chat.id}`}>Message the Outreach Assistant</label><textarea id={`assistant-input-${chat.id}`} value={draft} rows={1} maxLength={4000} placeholder={chat.leadIds.length ? 'Ask about this lead…' : 'Ask how the dashboard works, or drag a lead in…'} onChange={(event) => setDraft(event.target.value)} onKeyDown={key} disabled={busy} />
      {busy ? <button type="button" className="assistant-send" aria-label="Stop response" onClick={() => abort.current?.abort()}><ControlIcon name="stop" /></button> : <button type="submit" className="assistant-send" aria-label="Send message" disabled={!draft.trim()}><ControlIcon name="send" /></button>}
    </form>
    <p className="assistant-foot">Preview: scripted responses. Nothing is changed or sent.</p>
  </div>;
}

// Floating button + popover. Drag a lead card over the button and it opens.
export function AssistantDock({ currentPath, currentLead }: { currentPath: string; currentLead: ChatLead | null }) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [chat, setChat] = useState<Chat>(() => newChat());
  useEffect(() => {
    // Body-level listener so the button lights up as soon as a card is picked up.
    const on = (event: globalThis.DragEvent) => { if (event.dataTransfer && Array.from(event.dataTransfer.types).includes(LEAD_MIME)) setArmed(true); };
    const off = () => setArmed(false);
    document.addEventListener('dragstart', on); document.addEventListener('dragend', off); document.addEventListener('drop', off);
    return () => { document.removeEventListener('dragstart', on); document.removeEventListener('dragend', off); document.removeEventListener('drop', off); };
  }, []);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setOpen((current) => !current); } if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey);
  }, []);
  async function dropOnButton(event: DragEvent) {
    event.preventDefault(); setArmed(false);
    setOpen(true);
    const lead = await draggedLead(event);
    if (lead) setChat((current) => withLead(current, lead));
  }
  function loadCurrent() { if (currentLead) setChat((current) => withLead(current, currentLead)); }
  function openFullPage() {
    // Hand the popover's chat to the full page so nothing is lost.
    saveChats([{ ...chat, title: chat.messages[0]?.content.slice(0, 60) ?? chat.title }, ...loadChats().filter((item) => item.id !== chat.id)]);
    window.open(withBase(`/assistant?chat=${chat.id}`), '_blank', 'noopener');
  }
  return <>
    {open && <div className="assistant-pop" role="dialog" aria-label="Outreach Assistant">
      <AssistantChat chat={chat} currentPath={currentPath} onChange={setChat} compact header={<div className="assistant-head">
        <button type="button" className="assistant-logo" aria-label="Open the assistant in a new tab" title="Open the assistant in a new tab" onClick={openFullPage}><SparkIcon /></button>
        <div><strong>Outreach Assistant<PreviewBadge /></strong><small>Scripted responses · no AI service connected</small></div>
        <div className="assistant-head-actions">
          {currentLead && !chat.leadIds.includes(currentLead.id) && chat.leadIds.length < MAX_LEADS && <button type="button" onClick={loadCurrent}>Load this lead</button>}
          <button type="button" onClick={() => setChat(newChat())} title="New chat" aria-label="New chat"><ControlIcon name="plus" /></button>
          <button type="button" onClick={openFullPage} title="Open in new tab" aria-label="Open in new tab"><ControlIcon name="external" /></button>
          <button type="button" onClick={() => setOpen(false)} title="Close" aria-label="Close assistant"><ControlIcon name="close" /></button>
        </div>
      </div>} />
    </div>}
    <button type="button" className={`assistant-fab ${open ? 'is-open' : ''} ${armed ? 'is-armed' : ''}`} aria-label="Outreach Assistant (Ctrl+K)" title="Outreach Assistant (Ctrl+K)" onClick={() => setOpen((current) => !current)}
      onDragOver={(event) => { if (isLeadDrag(event)) event.preventDefault(); }} onDrop={dropOnButton}>
      <SparkIcon /><span className="assistant-fab-label">Assistant</span>{armed && <span className="assistant-fab-hint">Drop lead here</span>}{chat.leadIds.length > 0 && !open && <b>{chat.leadIds.length}</b>}
    </button>
  </>;
}

/** Picker search: up to PICKER_LIMIT cases matching the text (name, phone, email, id), after a short pause. */
function useLeadSearch(search: string): LeadCard[] {
  const query = search.trim();
  const [found, setFound] = useState<{ query: string; items: LeadCard[] }>({ query: '', items: [] });
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query, date: 'all', limit: String(PICKER_LIMIT) });
      dashboardFetch(`/api/dashboard/cards?${params.toString()}`, { signal: controller.signal })
        .then((response) => response.ok ? response.json() as Promise<CardPage> : Promise.reject(new Error(`cards ${response.status}`)))
        .then((page) => setFound({ query, items: page.items }))
        .catch(() => { /* aborted or offline: keep the last results */ });
    }, PICKER_DEBOUNCE_MS);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);
  return query && found.query === query ? found.items : [];
}

// Full page: chat history on the left, lead picker, and the same chat body.
export function AssistantPage({ initialChatId }: { initialChatId: string | null }) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [search, setSearch] = useState('');
  const matches = useLeadSearch(search);
  useEffect(() => {
    // localStorage exists only in the browser: read it after hydration.
    const stored = loadChats();
    const first = stored.find((chat) => chat.id === initialChatId) ?? stored[0] ?? newChat();
    setChats(stored.some((chat) => chat.id === first.id) ? stored : [first, ...stored]); // eslint-disable-line react-hooks/set-state-in-effect
    setActiveId(first.id);
  }, [initialChatId]);
  const active = chats.find((chat) => chat.id === activeId);
  function update(next: Chat) { setChats((current) => { const list = [next, ...current.filter((chat) => chat.id !== next.id)]; saveChats(list); return list; }); }
  function create() { const chat = newChat(); setChats((current) => { const list = [chat, ...current]; saveChats(list); return list; }); setActiveId(chat.id); }
  function remove(id: string) { setChats((current) => { const remaining = current.filter((chat) => chat.id !== id); const list = remaining.length ? remaining : [newChat()]; saveChats(list); if (id === activeId) setActiveId(list[0].id); return list; }); }
  if (!active) return null;
  return <div className="assistant-page">
    <h1 className="sr-only">Outreach Assistant</h1>
    <aside className="assistant-history">
      <button type="button" className="primary icon-label" onClick={create}><ControlIcon name="plus" />New chat</button>
      <div className="assistant-history-list">{chats.map((chat) => <div className={`assistant-history-item ${chat.id === activeId ? 'selected' : ''}`} key={chat.id}><button type="button" aria-pressed={chat.id === activeId} onClick={() => setActiveId(chat.id)}><strong>{chat.title}</strong><small>{chat.leadIds.length ? `${chat.leadIds.length} lead${chat.leadIds.length > 1 ? 's' : ''} · ` : ''}{new Date(chat.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small></button><button type="button" aria-label={`Delete ${chat.title}`} onClick={() => remove(chat.id)}><ControlIcon name="close" /></button></div>)}</div>
    </aside>
    <section className="assistant-main">
      <div className="assistant-picker">
        <label className="sr-only" htmlFor="assistant-lead-search">Add a lead to this chat</label><input id="assistant-lead-search" value={search} placeholder={active.leadIds.length >= MAX_LEADS ? `Up to ${MAX_LEADS} leads per chat` : 'Add a lead by name…'} disabled={active.leadIds.length >= MAX_LEADS} onChange={(event) => setSearch(event.target.value)} />
        {matches.length > 0 && <div className="assistant-picker-results">{matches.map((lead) => <button type="button" key={lead.id} disabled={active.leadIds.includes(lead.id)} onClick={() => { update(withLead(active, lead)); setSearch(''); }}><strong>{lead.full_name}</strong><small>{[lead.location, statusMeta[lead.stage].label].filter(Boolean).join(' · ')}</small></button>)}</div>}
      </div>
      <AssistantChat chat={active} currentPath="/assistant" onChange={update} header={<div className="assistant-head"><span className="assistant-logo" aria-hidden="true"><SparkIcon /></span><div><strong>Outreach Assistant<PreviewBadge /></strong><small>Scripted responses · no AI service connected</small></div></div>} />
    </section>
  </div>;
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  // The theme is stamped on <html> before hydration by the layout script; read it once mounted.
  useEffect(() => { setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'); }, []); // eslint-disable-line react-hooks/set-state-in-effect
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('perform-theme', next); } catch { /* storage unavailable */ }
    setTheme(next);
  }
  return <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
    {theme === 'dark'
      ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      : <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>}
  </button>;
}
