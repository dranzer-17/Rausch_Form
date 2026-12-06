// Small presentational building blocks shared by the dashboard shell and the
// lead workspace tabs. No data fetching and no app state here.
import type { ReactNode } from 'react';
import Link from './nav';
import type { LeadStage } from './dashboard-data';
import { displayEnum, statusTone } from './display';
import { PreviewBadge } from './PreviewBadge';

export const statusMeta: Record<LeadStage, { label: string }> = {
  new: { label: 'New' },
  cadence: { label: 'In Cadence' },
  attention: { label: 'Needs Attention' },
  booked: { label: 'Booked' },
  closed: { label: 'Closed' },
};

export function PauseIcon() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" rx="1.2" /><rect x="14" y="4.5" width="4" height="15" rx="1.2" />
  </svg>;
}
export function PhoneIcon({ size = 16 }: { size?: number }) {
  return <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.3 3.3 7.6 3l1.2 3.4-1.5 1.2a11 11 0 0 0 5.1 5.1l1.2-1.5 3.4 1.2-.3 2.3a2.2 2.2 0 0 1-2.2 1.9C8.4 16.6 3.4 11.6 3.4 5.5a2.2 2.2 0 0 1 1.9-2.2Z" /></svg>;
}
export function MessageIcon({ size = 16 }: { size?: number }) {
  return <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.2 4.2h13.6v9.4H8l-3.7 2.2v-2.2H3.2V4.2Z" /></svg>;
}
export function CalendarIcon({ size = 20 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4m-7 8 2 2 4-4" /></svg>;
}

export function StatusGlyph({ stage, size = 'normal' }: { stage: LeadStage; size?: 'compact' | 'normal' | 'large' }) {
  const icons: Record<LeadStage, ReactNode> = {
    new: <><circle cx="9" cy="7" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2H3m15-10v6m-3-3h6" /></>,
    cadence: <><path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" /></>,
    attention: <><path d="m12 3 10 18H2L12 3Zm0 6v5m0 3v.1" /></>,
    booked: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    closed: <><circle cx="12" cy="12" r="9" /><path d="m7 12 3 3 6-6" /></>,
  };
  return <span className={`status-glyph ${stage} ${size}`} aria-hidden="true">{size === 'large' ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{icons[stage]}</svg> : <i />}</span>;
}

export function StatusBadge({ stage, paused = false }: { stage: LeadStage; paused?: boolean }) {
  if (paused) return <span className="status-pill paused"><PauseIcon />Paused</span>;
  return <span className={`status-pill ${stage}`}><StatusGlyph stage={stage} size="compact" />{statusMeta[stage].label}</span>;
}

export function StatusText({ status }: { status: string }) {
  return <span className={`status-text ${statusTone(status)}`}><i aria-hidden="true" />{displayEnum(status)}</span>;
}

export function PageTitle({ title, subtitle, tools, preview = false }: { title: string; subtitle: string; tools?: ReactNode; preview?: boolean }) {
  return <header className="page-heading"><div><h1>{title}{preview && <PreviewBadge />}</h1><p>{subtitle}</p></div>{tools && <div className="page-tools">{tools}</div>}</header>;
}

export function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return <section className={className ? `panel ${className}` : 'panel'}>{title && <h2>{title}</h2>}{children}</section>;
}

export function Alert({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' | 'success' | 'danger' }) {
  return <div className={`alert ${tone}`} role={tone === 'danger' ? 'alert' : undefined}><b aria-hidden="true">{tone === 'warning' || tone === 'danger' ? '!' : tone === 'success' ? '✓' : 'i'}</b><div>{children}</div></div>;
}

export function Empty({ title, body }: { title: string; body: string }) {
  return <div className="empty"><h2>{title}</h2><p>{body}</p></div>;
}

export function ConversationTabs({ id, active }: { id: string; active: 'sms' | 'calls' }) {
  return <nav className="conversation-tabs" aria-label="Conversations">
    <Link className={active === 'sms' ? 'active' : ''} aria-current={active === 'sms' ? 'page' : undefined} href={`/leads/${id}/conversations/sms`}><MessageIcon />SMS</Link>
    <Link className={active === 'calls' ? 'active' : ''} aria-current={active === 'calls' ? 'page' : undefined} href={`/leads/${id}/conversations/calls`}><PhoneIcon />Call transcripts</Link>
  </nav>;
}

export function initials(name: string) {
  return name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}
