// Unit tests for the three small leftovers: id check, truncated-transcript note.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isUuid } from '../../lib/uuid.ts';
import { isTruncatedMarker, TRUNCATED_MARKER } from '../../components/dashboard/lead/lead-format.ts';
import { matchLines } from '../../components/dashboard/lead/transcript-search.ts';

describe('isUuid', () => {
  it('accepts a uuid in any case and rejects everything else', () => {
    assert.equal(isUuid('00000000-0000-4000-8000-000000000001'), true);
    assert.equal(isUuid('0A1B2C3D-0000-4000-8000-00000000ABCD'), true);
    for (const bad of ['', 'not-a-uuid', '123', '00000000-0000-4000-8000-00000000000', '00000000-0000-4000-8000-0000000000012', "00000000-0000-4000-8000-000000000001'; drop table leads;--", ' 00000000-0000-4000-8000-000000000001']) {
      assert.equal(isUuid(bad), false, bad);
    }
  });
});

describe('truncated transcript marker', () => {
  it('is recognised (also with spaces) and a real sentence is not', () => {
    assert.equal(isTruncatedMarker({ text: TRUNCATED_MARKER }), true);
    assert.equal(isTruncatedMarker({ text: `  ${TRUNCATED_MARKER}\n` }), true);
    assert.equal(isTruncatedMarker({ text: 'The transcript is truncated, sorry' }), false);
  });
  it('is never a search hit', () => {
    const messages = [
      { role: 'agent' as const, text: 'Your transcript is ready', at_seconds: null },
      { role: 'agent' as const, text: TRUNCATED_MARKER, at_seconds: null },
    ];
    assert.deepEqual(matchLines(messages, 'transcript'), [0]);
  });
});
