// Client SMS-agent feedback (Dec 2026): needs-staff reason on cards, text leads = Inbound / Text message,
// failed texts are never counted as sent. Run:
//   node --experimental-strip-types --test tests/dashboard/sms-feedback.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCards, buildCardsPage, findCard, isTextLead, leadFromRow, planStageMove, smsStaffReason, type CardRecord } from '../../lib/crm-cards.ts';
import { buildLiveVisitIndex, buildMessages, buildTimeline, storedTextDelivery, submittedBy, textDeliveryCounts } from '../../lib/crm-shape.ts';
import { DEFAULT_LEAD_FILTERS, type LeadFilters } from '../../lib/lead-filters.ts';
import { leadSource, operationalMessage } from '../../components/dashboard/display.ts';
import { textCounts, textsLine } from '../../components/dashboard/lead/lead-format.ts';
import type { InboundCallRow, LeadRow, SmsRow } from '../../lib/db.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TODAY = '2026-12-18';

function lead(over: Partial<LeadRow> & { id: string }): LeadRow {
  return {
    full_name: 'Lee Example', phone: null, email: null, service_of_interest: 'Physical Therapy', preferred_location: null,
    source_campaign: 'website_form', queue_status: 'new', lead_outcome: null, call_attempts: 0, last_called_at: null, sms_sent_at: null,
    callback_requested_at: null, callback_notes: null, notes: null, created_at: '2026-12-17T17:00:00+00:00', ...over,
  };
}

function call(over: Partial<InboundCallRow> & { id: string }): InboundCallRow {
  return {
    call_id: `call-${over.id}`, crm_status: 'complete', appointment_id: null, caller_name: null, caller_number: null, location: null,
    route: null, notes: null, duration_seconds: 60, started_at: '2026-12-17T18:00:00+00:00',
    ended_at: '2026-12-17T18:01:00+00:00', created_at: '2026-12-17T18:00:00+00:00', ...over,
  };
}

const cards = (leads: LeadRow[], calls: InboundCallRow[] = []): CardRecord[] =>
  buildCards({ leads, inboundCalls: calls, callStats: [] }, buildLiveVisitIndex([]));
const filters = (over: Partial<LeadFilters> = {}): LeadFilters => ({ ...DEFAULT_LEAD_FILTERS, preset: 'all', ...over });
const ids = (records: CardRecord[], f: LeadFilters) =>
  buildCardsPage(records, f, TODAY, { stage: null, cursor: null, limit: 50 }).items.map((c) => c.id).sort();

// The placeholder lead from the client's test text (fictional phone).
const placeholder = lead({
  id: uuid(1), full_name: 'Unknown texter ***0101', phone: '+19495550101', source_campaign: 'sms_inbound', queue_status: 'manual_follow_up',
  lead_outcome: 'manual', notes: 'Texted in (SMS agent); front desk follow-up needed.', sms_placeholder: true, sms_source: 'sms_agent',
  sms_needs_staff: { reason: 'a reply failed to send, please text/call them', at: '2026-12-17T18:00:00Z', best_time: null },
});

describe('1) needs-staff reason on board / Overview / Review Queue', () => {
  it('the card review_reason is the SMS reason, not the generic placeholder note', () => {
    const card = findCard(cards([placeholder]), uuid(1))!.card;
    assert.equal(card.stage, 'attention');
    assert.equal(card.review_reason, 'Text: A reply failed to send, please text/call them');
    assert.equal(operationalMessage(card.review_reason), 'Text: A reply failed to send, please text/call them');
  });

  it('short reasons are shown as written too (never the generic message rewrite)', () => {
    const row = lead({ id: uuid(2), queue_status: 'manual_follow_up', sms_needs_staff: { reason: 'AI off' } });
    assert.equal(leadFromRow(row).review_reason, 'Text: AI off');
    assert.equal(operationalMessage('Text: AI off'), 'Text: AI off');
    assert.equal(operationalMessage('Text: Billing question'), 'Text: Billing question');
  });

  it('no flag -> the old reason (callback notes, notes, default)', () => {
    assert.equal(leadFromRow(lead({ id: uuid(3), queue_status: 'manual_follow_up', notes: 'Asked for a callback tomorrow' })).review_reason, 'Asked for a callback tomorrow');
    assert.equal(leadFromRow(lead({ id: uuid(4), queue_status: 'manual_follow_up', sms_needs_staff: {} })).review_reason, 'Needs staff follow-up');
    assert.equal(smsStaffReason(null), null);
    assert.equal(smsStaffReason({ sms_needs_staff: { reason: '  ' } }), null);
  });

  it('a very long merged reason is cut', () => {
    const r = smsStaffReason({ sms_needs_staff: { reason: 'x'.repeat(600) } })!;
    assert.ok(r.length <= 300 && r.endsWith('…'));
  });
});

describe('2) text leads: source Text message, kind Inbound', () => {
  const saved = lead({ id: uuid(10), full_name: 'Sam Texter', phone: '9495550110', source_campaign: 'sms_inbound', queue_status: 'message_sent', sms_source: 'sms_agent' });
  const metaOnly = lead({ id: uuid(11), full_name: 'Ana Meta', phone: '9495550111', source_campaign: null, sms_source: 'sms_agent' });
  const web = lead({ id: uuid(12), full_name: 'Web Person', phone: '9495550112' });
  const textAndCall = lead({ id: uuid(13), full_name: 'Kit Both', phone: '9495550113', source_campaign: 'sms_inbound' });
  const records = cards([placeholder, saved, metaOnly, web, textAndCall], [call({ id: uuid(14), caller_number: '9495550113', caller_name: 'Kit Both' })]);

  it('isTextLead: source_campaign sms_inbound or metadata.source sms_agent', () => {
    assert.equal(isTextLead(saved), true);
    assert.equal(isTextLead(metaOnly), true);
    assert.equal(isTextLead(web), false);
    assert.equal(isTextLead(null), false);
  });

  it('cards: kind inbound + source sms_inbound, website leads unchanged', () => {
    for (const id of [uuid(1), uuid(10), uuid(11), uuid(13)]) {
      const card = findCard(records, id)!.card;
      assert.equal(card.kind, 'inbound', id);
      assert.equal(card.source, 'sms_inbound', id);
      assert.equal(leadSource(card.source).label, 'Text message');
    }
    const w = findCard(records, uuid(12))!.card;
    assert.equal(w.kind, 'outbound');
    assert.equal(leadSource(w.source).label, 'Website form');
    assert.equal(submittedBy('sms_inbound'), 'Text message');
  });

  it('source filter: Inbound includes text leads, Outbound excludes them', () => {
    assert.deepEqual(ids(records, filters({ source: 'inbound' })), [uuid(1), uuid(10), uuid(11), uuid(13)].sort());
    assert.deepEqual(ids(records, filters({ source: 'outbound' })), [uuid(12)]);
  });

  it('stage moves still treat a text lead as a lead (all stages, lead row updated)', () => {
    const rec = findCard(records, uuid(10))!;
    assert.deepEqual(rec.card.allowed_stages, ['new', 'cadence', 'attention', 'booked', 'closed']);
    assert.equal(rec.card.lead_stage, 'cadence');
    assert.deepEqual(planStageMove(rec, 'closed'), { leadId: uuid(10), leadStage: 'closed', inbound: [] });
  });
});

describe('5) failed / unsent texts are never "sent"', () => {
  const sms = (n: number, over: Partial<SmsRow>): SmsRow => ({
    id: uuid(100 + n), lead_id: uuid(1), message: `text ${n}`, created_at: `2026-12-17T18:0${n}:00Z`, intent: 'elliot',
    direction: 'outbound', role: 'assistant', ...over,
  });
  const rows: SmsRow[] = [
    sms(0, { direction: 'inbound', role: 'user', intent: null, status: 'received' }),
    sms(1, { status: 'failed' }),
    sms(2, { status: 'skipped' }),
    sms(3, { status: 'recorded' }),
    sms(4, { status: 'sending' }),
    sms(5, { status: 'sent' }),
    sms(6, {}),                       // no status (before migration 011) = sent
  ];

  it('storedTextDelivery maps sms_conversations.status', () => {
    assert.deepEqual(rows.map(storedTextDelivery), ['received', 'failed', 'not_sent', 'not_sent', 'sending', 'delivered', 'delivered']);
    assert.equal(storedTextDelivery({ direction: 'outbound', role: null, status: 'constructor' }), 'delivered');
  });

  it('SMS tab messages carry failed / not sent with a plain reason', () => {
    const messages = buildMessages(rows, []);
    assert.deepEqual(messages.map((m) => m.delivery_status), ['received', 'failed', 'not_sent', 'not_sent', 'sending', 'delivered', 'delivered']);
    assert.equal(messages[1].failure_reason, 'The text could not be sent');
    assert.match(messages[2].failure_reason!, /opted out/);
    assert.equal(messages[5].failure_reason, null);
    const timeline = buildTimeline({ leadId: uuid(1), submitted: null, calls: [], messages, appointments: [], cancelledAt: new Map(), cancelledByInbound: new Set() });
    const titles = timeline.map((e) => e.title);
    assert.ok(titles.includes('Elliot failed'));
    assert.ok(titles.includes('Elliot not sent'));
    assert.ok(!titles.includes('Elliot sent') || titles.filter((t) => t === 'Elliot sent').length === 2);
  });

  it('metrics: only real sends count as sent', () => {
    assert.deepEqual(textDeliveryCounts({ conversations: rows, notifications: [] }), { sent: 4, delivered: 2, failed: 1, pending: 1 });
  });

  it('client case: one inbound text + one failed reply -> "1 failed · 1 received", contact = their text', () => {
    const messages = buildMessages([rows[0], rows[1]], []);
    const counts = textCounts(messages);
    assert.equal(textsLine(counts), '1 failed · 1 received');
    assert.equal(counts.lastContactAt, rows[0].created_at);
    assert.equal(textsLine(textCounts([])), 'None sent');
    assert.equal(textsLine(textCounts(buildMessages(rows, []))), '2 sent · 1 failed · 2 not sent · 1 sending · 1 received');
  });
});
