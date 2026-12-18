// Kris feedback polish (Dec 18 2026): short needs-staff reason as Next step, no made-up lead type for
// unknown texters, 'contacted' = we reached them or they reached us. Run:
//   node --experimental-strip-types --test tests/dashboard/sms-polish.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCards, findCard, isContacted, leadFromRow, leadStats, SMS_NEXT_STEP_MAX, smsNextStep, type CardRecord } from '../../lib/crm-cards.ts';
import { buildLiveVisitIndex } from '../../lib/crm-shape.ts';
import type { CallStatsRow, InboundCallRow, LeadRow, SmsContactRow } from '../../lib/db.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TODAY = '2026-12-18';

function lead(over: Partial<LeadRow> & { id: string }): LeadRow {
  return {
    full_name: 'Lee Example', phone: null, email: null, service_of_interest: 'Physical Therapy', preferred_location: null,
    source_campaign: 'website_form', queue_status: 'new', lead_outcome: null, call_attempts: 0, last_called_at: null, sms_sent_at: null,
    callback_requested_at: null, callback_notes: null, notes: null, created_at: '2026-12-17T17:00:00+00:00', ...over,
  };
}

const cards = (leads: LeadRow[], opts: { calls?: InboundCallRow[]; stats?: CallStatsRow[]; sms?: SmsContactRow[] } = {}): CardRecord[] =>
  buildCards({ leads, inboundCalls: opts.calls ?? [], callStats: opts.stats ?? [], smsContacts: opts.sms }, buildLiveVisitIndex([]));

const flagged = (reason: string, over: Partial<LeadRow> = {}) => lead({
  id: uuid(1), full_name: 'Unknown texter ***0101', phone: '+19495550101', source_campaign: 'sms_inbound', queue_status: 'manual_follow_up',
  lead_outcome: 'manual', sms_placeholder: true, sms_source: 'sms_agent', service_of_interest: null,
  sms_needs_staff: { reason, at: '2026-12-17T18:00:00Z', best_time: null }, ...over,
});

describe('1) Next step = short needs-staff reason', () => {
  it('failed reply: first clause, capitalised, Text: prefix (board, list and Today\'s Work all read next_step)', () => {
    const card = findCard(cards([flagged('a reply failed to send, please text/call them')]), uuid(1))!.card;
    assert.equal(card.next_step, 'Text: A reply failed to send');
    assert.equal(card.review_reason, 'Text: A reply failed to send, please text/call them', 'full reason unchanged');
  });

  it('clause split ignores commas inside brackets; auto: dropped', () => {
    assert.equal(smsNextStep({ sms_needs_staff: { reason: 'too many texts (16 in 2 min, 20 in 24h), AI paused' } }), 'Text: Too many texts (16 in 2 min, 20 in 24h)');
    assert.equal(smsNextStep({ sms_needs_staff: { reason: 'auto: Elliot told the texter the front desk will reach out' } }), 'Text: Elliot told the texter the front desk…');
  });

  it('long reason cut on a word with …, never over the max', () => {
    const step = smsNextStep({ sms_needs_staff: { reason: 'possible emergency texted from an opted-out phone with lots of extra words here' } })!;
    assert.ok(step.length <= SMS_NEXT_STEP_MAX, step);
    assert.ok(step.endsWith('…') && !step.endsWith(' …'), step);
    const word = smsNextStep({ sms_needs_staff: { reason: 'x'.repeat(200) } })!;
    assert.ok(word.length <= SMS_NEXT_STEP_MAX && word.endsWith('…'));
  });

  it('merged reasons: the first (emergency) one + "(+N more)"', () => {
    const step = smsNextStep({ sms_needs_staff: { reason: 'possible emergency texted | sent a photo, check SMS tab | AI off' } })!;
    assert.equal(step, 'Text: Possible emergency texted (+2 more)');
    const cut = smsNextStep({ sms_needs_staff: { reason: 'possible emergency texted at night | AI off' } })!;
    assert.equal(cut, 'Text: Possible emergency texted at… (+1 more)');
    const long = smsNextStep({ sms_needs_staff: { reason: `${'word '.repeat(30)}| AI off` } })!;
    assert.ok(long.length <= SMS_NEXT_STEP_MAX && long.endsWith('… (+1 more)'), long);
  });

  it('fallbacks: no flag -> Staff follow-up; callback time still wins; other stages unchanged', () => {
    assert.equal(leadFromRow(lead({ id: uuid(2), queue_status: 'manual_follow_up' })).next_step, 'Staff follow-up');
    assert.equal(leadFromRow(lead({ id: uuid(3), queue_status: 'manual_follow_up', sms_needs_staff: {} })).next_step, 'Staff follow-up');
    assert.equal(leadFromRow(flagged('AI off', { callback_requested_at: '2026-12-19T17:00:00Z' })).next_step, 'Call back at requested time');
    assert.equal(leadFromRow(flagged('AI off', { queue_status: 'message_sent' })).next_step, 'Scheduling call');
    assert.equal(smsNextStep(null), null);
    assert.equal(smsNextStep({ sms_needs_staff: { reason: '  ', at: '2026-12-17T18:00:00Z' } }), 'Text: Needs a staff follow-up');
  });
});

describe('2) lead type: never made up for an unknown texter', () => {
  it('placeholder: no lead type even if an old row stored the default', () => {
    assert.equal(leadFromRow(flagged('AI off')).lead_type, undefined);
    assert.equal(leadFromRow(flagged('AI off', { service_of_interest: 'Physical Therapy' })).lead_type, undefined);
  });
  it('empty / blank service -> none (UI shows Not given); a real service is kept', () => {
    assert.equal(leadFromRow(lead({ id: uuid(4), service_of_interest: null })).lead_type, undefined);
    assert.equal(leadFromRow(lead({ id: uuid(5), service_of_interest: '  ' })).lead_type, undefined);
    assert.equal(leadFromRow(lead({ id: uuid(6), service_of_interest: 'Pelvic Health', sms_placeholder: false })).lead_type, 'Pelvic Health');
  });
});

describe('3) contacted = we reached them or they reached us', () => {
  const texter = flagged('a reply failed to send, please text/call them');
  it('an inbound text counts even when our reply failed (the client case: 1 referral, 1 contacted)', () => {
    const stats = leadStats(cards([texter], { sms: [{ lead_id: uuid(1), last_received_at: '2026-12-17T18:00:00Z', last_delivered_at: null }] }), TODAY);
    assert.equal(stats.total, 1);
    assert.equal(stats.contacted, 1);
  });

  it('failed / not-sent only (no received, no delivered row) is not contact; sms_sent_at alone is not contact', () => {
    assert.equal(leadStats(cards([texter], { sms: [{ lead_id: uuid(1), last_received_at: null, last_delivered_at: null }] }), TODAY).contacted, 0);
    assert.equal(leadStats(cards([lead({ id: uuid(7), sms_sent_at: '2026-12-17T18:00:00Z' })]), TODAY).contacted, 0);
  });

  it('a delivered text, an AI call, last_called_at or an inbound call counts', () => {
    const a = lead({ id: uuid(8), phone: '9495550108' });
    const b = lead({ id: uuid(9), phone: '9495550109' });
    const c = lead({ id: uuid(10), phone: '9495550110', last_called_at: '2026-12-17T18:00:00Z' });
    const d = lead({ id: uuid(11), phone: '9495550111', full_name: 'Kit Both' });
    const e = lead({ id: uuid(12), phone: '9495550112' });
    const inbound: InboundCallRow = {
      id: uuid(13), call_id: 'c13', crm_status: 'complete', appointment_id: null, caller_name: 'Kit Both', caller_number: '9495550111',
      location: null, route: null, notes: null, duration_seconds: 60, started_at: '2026-12-17T18:00:00Z', ended_at: '2026-12-17T18:01:00Z', created_at: '2026-12-17T18:00:00Z',
    };
    const records = cards([a, b, c, d, e], {
      sms: [{ lead_id: uuid(8), last_received_at: null, last_delivered_at: '2026-12-17T18:00:00Z' }],
      stats: [{ lead_id: uuid(9), call_count: 1, last_call_at: '2026-12-17T18:00:00Z' }],
      calls: [inbound],
    });
    assert.deepEqual(records.filter((r) => r.contacted).map((r) => r.card.id).sort(), [uuid(8), uuid(9), uuid(10), uuid(11)]);
    assert.equal(leadStats(records, TODAY).contacted, 4);
    assert.equal(leadStats(records, TODAY).total, 5, 'total unchanged');
  });

  it('isContacted directly', () => {
    assert.equal(isContacted(0, null, undefined), false);
    assert.equal(isContacted(1, null, undefined), true);
    assert.equal(isContacted(0, { last_called_at: null }, { lead_id: 'x', last_received_at: '2026-12-17T18:00:00Z', last_delivered_at: null }), true);
  });
});
