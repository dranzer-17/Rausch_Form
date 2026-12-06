import type { LeadDetail, LeadMessage, LeadStage, NumberBlock } from '../dashboard-data';
import { clinicDateTime } from '../display';
import { ConversationTabs, Empty, Panel, StatusBadge, StatusText } from '../ui';
import './lead.css';

// Splits the stored body around URLs so booking links stay clickable; CSS keeps the line breaks.
function MessageBody({ body }: { body: string }) {
  const parts = body.split(/(https?:\/\/[^\s]+)/g);
  return <p className="message-body">{parts.map((part, index) => /^https?:\/\//.test(part)
    ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
    : <span key={index}>{part}</span>)}</p>;
}

function deliveryLine(message: LeadMessage) {
  if (message.delivery_status === 'failed') return <span className="message-status failed">Failed{message.failure_reason ? `: ${message.failure_reason}` : ''}</span>;
  if (message.delivery_status === 'delivered') return <span className="message-status">Sent</span>;
  return null;
}

function Message({ message, patient }: { message: LeadMessage; patient: string }) {
  const sender = message.direction === 'outbound' ? 'Practice Team' : patient;
  return <div className={`message ${message.direction}${message.delivery_status === 'failed' ? ' failed' : ''}`}>
    <small>{sender} · {message.label} · {clinicDateTime(message.occurred_at)}</small>
    {message.body ? <MessageBody body={message.body} /> : <p className="message-body message-placeholder">{message.label} (text not stored)</p>}
    {deliveryLine(message)}
  </div>;
}

/** SMS tab: the read-only thread of texts the system sent or received. Two-way texting comes with the SMS agent. */
export function SmsTab({ detail }: { detail: LeadDetail }) {
  const lead = detail.lead;
  const blocked = Boolean(lead.number_block as NumberBlock | null | undefined);
  const lastText = detail.messages.at(-1)?.occurred_at ?? null;
  return <>
    <ConversationTabs id={lead.id} active="sms" />
    <div className="conversation-layout">
      <Panel title="SMS conversation">
        {detail.messages.length
          ? <div className="messages">{detail.messages.map((message) => <Message message={message} patient={lead.full_name} key={message.id} />)}</div>
          : <Empty title="No texts yet" body="Texts sent to or received from this lead will appear here." />}
        <aside className="sms-soon">
          <b aria-hidden="true">i</b>
          <div><strong>Two-way SMS coming soon</strong><p>Texts the system sends (confirmations, reminders) show above. Replying from here will be turned on with the SMS agent.</p></div>
        </aside>
      </Panel>
      <div className="stack">
        <Panel title="Conversation context">
          <dl className="detail-list">
            <div><dt>Status</dt><dd><StatusBadge stage={String(lead.stage ?? 'cadence') as LeadStage} paused={lead.cadence_state === 'paused'} /></dd></div>
            <div><dt>Next step</dt><dd>{String(lead.next_step ?? 'No planned event')}</dd></div>
            <div><dt>Consent</dt><dd><StatusText status={blocked ? 'Do not contact' : 'Contact permitted'} /></dd></div>
            <div><dt>Last text</dt><dd>{lastText ? clinicDateTime(lastText) : 'No texts yet'}</dd></div>
          </dl>
        </Panel>
        <Panel title="About texts"><p className="muted">Only real texts sent through the practice number are listed. Patient replies will appear here once two-way SMS is live.</p></Panel>
      </div>
    </div>
  </>;
}
