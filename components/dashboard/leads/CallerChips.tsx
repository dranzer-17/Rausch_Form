import type { CallerKind } from '../dashboard-data';
import './leads.css';

const SOURCE_LABEL: Record<CallerKind, string> = {
  outbound: 'Outbound',
  inbound: 'Inbound',
  both: 'Outbound + Inbound',
};

function HandsetIcon() {
  return <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>;
}

function OutboundIcon() {
  return <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>;
}

/** Where the caller came from: the outbound (website) lead, inbound calls, or both. */
export function SourceChip({ kind }: { kind: CallerKind }) {
  return <span className={`src-chip ${kind}`}>{kind === 'outbound' ? <OutboundIcon /> : <HandsetIcon />}{SOURCE_LABEL[kind]}</span>;
}

/** '1 call' / 'N calls'; nothing when the caller has no calls. */
export function CallCountChip({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className="calls-count">{count === 1 ? '1 call' : `${count} calls`}</span>;
}
