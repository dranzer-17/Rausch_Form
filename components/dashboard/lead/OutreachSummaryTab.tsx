import Link from '../nav';
import type { LeadDetail, LeadStage, NumberBlock } from '../dashboard-data';
import { clinicDateTime, numberBlockMessage } from '../display';
import { Alert, Panel } from '../ui';
import { outreachHeadline } from './lead-format';
import './lead.css';

/**
 * Cadence tab for a live Rausch lead: a read-only summary of the automatic outreach.
 * Pausing, rescheduling steps and Do not contact are not connected for live leads yet,
 * so no control is offered that would only fail.
 */
export function OutreachSummaryTab({ detail }: { detail: LeadDetail }) {
  const { lead } = detail;
  const outboundCalls = detail.calls.filter((call) => call.direction === 'outbound').length;
  const inboundCalls = detail.calls.length - outboundCalls;
  const textsSent = detail.messages.filter((message) => message.direction === 'outbound' && message.delivery_status !== 'failed').length;
  const textsFailed = detail.messages.filter((message) => message.delivery_status === 'failed').length;
  // Inbound-only leads carry no outbound cadence (cadence_total 0).
  const calledIn = Number(lead.cadence_total ?? 0) === 0;
  const headline = outreachHeadline({ stage: String(lead.stage ?? 'cadence') as LeadStage, paused: lead.cadence_state === 'paused', calledIn });
  // Calls are newest first; an inbound lead's own row may not carry a contact time.
  const lastContact = lead.last_contacted_at ?? detail.calls[0]?.started_at ?? null;
  const block = (lead.number_block ?? null) as NumberBlock | null;
  const doNotContact = Boolean(block) || Boolean(lead.do_not_contact) || String(lead.status) === 'do_not_contact';

  return <div className="two-col wide-left cadence-page">
    <div className="stack">
      <Panel title={`${lead.full_name}’s outreach`}>
        <p className="panel-subtitle">{headline}</p>
        <dl className="detail-list">
          {!calledIn && <div><dt>Outreach plan</dt><dd>{String(lead.cadence_version_name ?? 'Rausch outreach')}</dd></div>}
          <div><dt>AI calls made</dt><dd>{outboundCalls}</dd></div>
          {inboundCalls > 0 && <div><dt>Calls from the patient</dt><dd>{inboundCalls}</dd></div>}
          <div><dt>Texts</dt><dd>{textsSent} sent{textsFailed ? ` · ${textsFailed} failed` : ''}</dd></div>
          <div><dt>Last contact</dt><dd>{lastContact ? clinicDateTime(lastContact) : 'No contact yet'}</dd></div>
          <div><dt>Next step</dt><dd>{String(lead.next_step ?? 'Nothing planned')}</dd></div>
          {Boolean(lead.next_scheduled_for) && <div><dt>Callback asked for</dt><dd>{clinicDateTime(lead.next_scheduled_for)}</dd></div>}
        </dl>
        <p className="outreach-more"><Link href={`/leads/${lead.id}/activity`}>See every call and text in Activity <span aria-hidden="true">→</span></Link></p>
      </Panel>
      <Alert><strong>Cadence editing is coming soon.</strong> Outreach for live leads runs automatically from the Rausch system. Pausing outreach and moving steps will be added here.</Alert>
    </div>
    <div className="stack">
      <Panel title="Contact rules">
        <dl className="detail-list">
          <div><dt>Do not contact</dt><dd><span className={`contact-rule ${doNotContact ? 'on' : 'off'}`}>{doNotContact ? 'On' : 'Off'}</span></dd></div>
        </dl>
        <p className="muted">{block ? numberBlockMessage(block) : doNotContact ? 'No calls or texts go to this number.' : 'Calls and texts to this number are allowed.'} Changing contact rules from the dashboard is coming soon.</p>
      </Panel>
    </div>
  </div>;
}
