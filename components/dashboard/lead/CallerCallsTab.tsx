import Link from '../nav';
import type { CallerKind, CallSession, LeadDetail } from '../dashboard-data';
import { clinicDateTime, leadSource } from '../display';
import { Empty, Panel } from '../ui';
import { SourceChip } from '../leads/CallerChips';
import { formatPhone } from '../page-parts';
import { OutcomeChip } from './OutcomeChip';
import { callClock } from './lead-format';
import './lead.css';

const SOURCE_LABEL: Record<CallerKind, string> = {
  outbound: 'Website form',
  inbound: 'Inbound call',
  both: 'Website form + inbound calls',
};

/** A lead that came in by text says so (with its calls); otherwise the caller kind, or 'Website form' with no calls. */
function callerSource(source: string, kind: CallerKind | null): string {
  if (leadSource(source).label === 'Text message') return kind ? 'Text message + inbound calls' : 'Text message';
  return kind ? SOURCE_LABEL[kind] : 'Website form';
}

function hasSavedText(call: CallSession) {
  return Boolean(call.transcript?.length || call.summary?.trim());
}

/** Every call of this caller (all calls of the phone's group), newest first. Reads detail.calls only. */
export function CallerCallsTab({ detail }: { detail: LeadDetail }) {
  const { lead, caller, calls } = detail;
  const phone = formatPhone(caller?.phone ?? (lead.phone_e164 as string | undefined) ?? (lead.phone as string | undefined));
  const transcriptHref = (call: CallSession) => `/leads/${lead.id}/conversations/calls?call=${encodeURIComponent(call.id)}`;
  const starts = calls.map((call) => call.started_at).filter(Boolean).sort();

  return <div className="two-col wide-left caller-calls">
    <Panel title={phone ? `All calls from ${phone}` : 'All calls'} className="caller-calls-panel">
      <p className="panel-subtitle">Newest first. Repeat calls from this number land here — they never make a new card.</p>
      {calls.length ? <div className="table-scroll">
        <table className="caller-calls-table">
          <thead><tr><th>Time</th><th>Direction</th><th>Outcome</th><th>Duration</th><th>Summary</th><th>Transcript</th></tr></thead>
          <tbody>{calls.map((call) => <tr key={`${call.direction}-${call.id}`}>
            <td><strong>{clinicDateTime(call.started_at)}</strong></td>
            <td><SourceChip kind={call.direction} /></td>
            <td><OutcomeChip outcome={call.outcome} label={call.outcome_label} /></td>
            <td>{callClock(call.duration_seconds)}</td>
            <td>{call.summary?.trim() ? <span className="caller-call-summary">{call.summary.trim()}</span> : <span className="muted">No summary saved</span>}</td>
            <td>{hasSavedText(call) ? <Link className="text-action" href={transcriptHref(call)}>View transcript</Link> : <span className="muted">No transcript</span>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <Empty title="No calls yet" body="Calls from this number will appear here." />}
    </Panel>
    <Panel title="Caller details">
      <dl className="detail-list caller-details">
        <div><dt>Phone</dt><dd>{phone ?? 'No phone recorded'}</dd></div>
        <div><dt>Source</dt><dd>{callerSource(String(lead.source ?? ''), caller?.kind ?? null)}</dd></div>
        <div><dt>First call</dt><dd>{clinicDateTime(caller?.first_call_at ?? starts[0])}</dd></div>
        <div><dt>Last call</dt><dd>{clinicDateTime(caller?.last_call_at ?? starts.at(-1))}</dd></div>
        <div><dt>Total calls</dt><dd>{caller?.call_count ?? calls.length}</dd></div>
        <div><dt>Owner</dt><dd>{String(lead.owner ?? 'Unassigned')}</dd></div>
      </dl>
    </Panel>
  </div>;
}
