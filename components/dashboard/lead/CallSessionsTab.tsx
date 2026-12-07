'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from '../nav';
import { cadenceCallNames } from '../cadence';
import type { CallSession, LeadDetail } from '../dashboard-data';
import { clinicDateTime } from '../display';
import { Alert, ConversationTabs, Empty, Panel, PhoneIcon } from '../ui';
import { CallDetail } from './CallDetail';
import { OutcomeChip } from './OutcomeChip';
import { callClock, callLength, initialCallId, transcriptPatientLabel } from './lead-format';
import './lead.css';

const DIRECTION_LABEL: Record<CallSession['direction'], string> = { outbound: 'Outbound', inbound: 'Inbound' };

function callMeta(call: CallSession) {
  const length = callLength(call.duration_seconds);
  if (length) return `${DIRECTION_LABEL[call.direction]} · ${length}`;
  return `${DIRECTION_LABEL[call.direction]} · ${call.outcome === 'no_answer' ? 'not picked up' : 'length not recorded'}`;
}

/** What text was kept for a call: the full transcript, only the AI summary, or nothing. */
function savedRecordNote(call: CallSession) {
  if (call.transcript?.length) return 'Full transcript saved for this call.';
  return call.summary?.trim() ? 'Only the AI summary was saved for this call.' : 'Nothing was saved for this call.';
}

/** Calls tab: sessions newest first; the booked call opens first unless ?call= names one. */
export function CallSessionsTab({ detail }: { detail: LeadDetail }) {
  const searchParams = useSearchParams();
  const calls = detail.calls;
  const [selectedId, setSelectedId] = useState(() => initialCallId(calls, searchParams.get('call')));
  const names = useMemo(() => cadenceCallNames(detail.events, calls), [detail.events, calls]);
  const selected = calls.find((call) => call.id === selectedId) ?? calls[0] ?? null;
  const patientLabel = transcriptPatientLabel(detail.lead.full_name);
  const titleOf = (call: CallSession) => names.get(call.id) ?? `Call on ${clinicDateTime(call.started_at)}`;
  const listRef = useRef<HTMLDivElement>(null);

  // A deep-linked call can sit below the fold of the scrolling list: bring it into view once,
  // moving only the list (never the page).
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('.call-session.selected');
    if (list && item && list.scrollHeight > list.clientHeight) list.scrollTop = item.offsetTop - 8;
  }, []);

  function selectCall(id: string) {
    setSelectedId(id);
    const next = new URLSearchParams(searchParams.toString());
    next.set('call', id);
    window.history.replaceState(null, '', `?${next.toString()}`);
  }

  return <>
    <ConversationTabs id={detail.lead.id} active="calls" />
    <div className="call-layout">
      <Panel title="Call sessions" className="call-sessions-panel">
        {calls.length ? <>
          <p className="panel-note">Newest first{calls.length > 1 ? ` · ${calls.length} calls` : ''}</p>
          <div className="call-session-list" ref={listRef}>
            {calls.map((call) => <button type="button" className={`call-session${selected?.id === call.id ? ' selected' : ''}`} aria-pressed={selected?.id === call.id} onClick={() => selectCall(call.id)} key={call.id}>
              <span><PhoneIcon size={18} /></span>
              <div><strong>{clinicDateTime(call.started_at)}</strong><OutcomeChip outcome={call.outcome} label={call.outcome_label} /><small>{callMeta(call)}</small></div>
            </button>)}
          </div>
        </> : <Empty title="No call sessions" body="Completed and attempted calls will appear here." />}
      </Panel>
      <Panel title={selected ? titleOf(selected) : 'Call transcript'}>
        {selected ? <CallDetail key={selected.id} call={selected} patientLabel={patientLabel} /> : <Empty title="No call selected" body="Choose a call session to see what was said." />}
      </Panel>
      <Panel title="Call context">
        {selected ? <>
          <dl className="detail-list">
            <div><dt>Call result</dt><dd><OutcomeChip outcome={selected.outcome} label={selected.outcome_label} /></dd></div>
            <div><dt>Direction</dt><dd>{DIRECTION_LABEL[selected.direction]}</dd></div>
            <div><dt>Duration</dt><dd>{callClock(selected.duration_seconds)}</dd></div>
            <div><dt>Next action</dt><dd>{String(detail.lead.next_step ?? 'No planned event')}</dd></div>
          </dl>
          <Alert tone={selected.transcript?.length ? 'success' : 'info'}>{savedRecordNote(selected)} Text only: no audio recording is stored.</Alert>
        </> : <Empty title="No call selected" body="Call details will appear after a call session is available." />}
      </Panel>
    </div>
  </>;
}
