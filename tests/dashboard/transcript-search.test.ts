// Run: node --experimental-strip-types --test tests/dashboard/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TranscriptMessage } from '../../components/dashboard/dashboard-data.ts';
import { transcriptPatientLabel } from '../../components/dashboard/lead/lead-format.ts';
import { highlightParts, matchLines } from '../../components/dashboard/lead/transcript-search.ts';

const lines: TranscriptMessage[] = [
  { role: 'agent', text: 'Hi, this is Riley from Rausch Physical Therapy.', at_seconds: 0 },
  { role: 'patient', text: 'Do you have (anything) at Dana Point?', at_seconds: 4.2 },
  { role: 'agent', text: 'Dana point is full; Laguna Niguel has 5:00 PM.', at_seconds: 9 },
  { role: 'patient', text: '¿Tienen algo el martes? 🙂', at_seconds: null },
];

test('matchLines is case-insensitive and returns line indexes', () => {
  assert.deepEqual(matchLines(lines, 'dana POINT'), [1, 2]);
  assert.deepEqual(matchLines(lines, '  riley '), [0]);
  assert.deepEqual(matchLines(lines, 'nothing here'), []);
});

test('matchLines: a blank query matches nothing', () => {
  assert.deepEqual(matchLines(lines, ''), []);
  assert.deepEqual(matchLines(lines, '   '), []);
});

test('regex characters are matched literally', () => {
  assert.deepEqual(matchLines(lines, '(anything)'), [1]);
  assert.deepEqual(matchLines(lines, '.*'), []);
  assert.deepEqual(matchLines(lines, '?'), [1, 3]);
  assert.deepEqual(highlightParts('a+b (c)?', '(c)?'), [{ text: 'a+b ', hit: false }, { text: '(c)?', hit: true }]);
});

test('highlightParts keeps the original text and casing', () => {
  const parts = highlightParts('Dana point and DANA Point', 'dana point');
  assert.deepEqual(parts, [
    { text: 'Dana point', hit: true },
    { text: ' and ', hit: false },
    { text: 'DANA Point', hit: true },
  ]);
  assert.equal(parts.map((part) => part.text).join(''), 'Dana point and DANA Point');
});

test('highlightParts: no query or no hit gives one plain part', () => {
  assert.deepEqual(highlightParts('Hello', ''), [{ text: 'Hello', hit: false }]);
  assert.deepEqual(highlightParts('Hello', 'xyz'), [{ text: 'Hello', hit: false }]);
  assert.deepEqual(highlightParts('', 'a'), [{ text: '', hit: false }]);
});

test('highlightParts handles emoji, accents and repeated hits', () => {
  assert.deepEqual(highlightParts('¿Tienen algo? 🙂', 'algo'), [
    { text: '¿Tienen ', hit: false }, { text: 'algo', hit: true }, { text: '? 🙂', hit: false },
  ]);
  assert.deepEqual(highlightParts('aaaa', 'aa'), [{ text: 'aa', hit: true }, { text: 'aa', hit: true }]);
});

test('transcriptPatientLabel shows only a real first name', () => {
  assert.equal(transcriptPatientLabel('Alex Sample'), 'Alex');
  assert.equal(transcriptPatientLabel('  Maria  José Ruiz '), 'Maria');
  assert.equal(transcriptPatientLabel(''), 'Caller');
  assert.equal(transcriptPatientLabel(null), 'Caller');
  assert.equal(transcriptPatientLabel('Unknown'), 'Caller');
  assert.equal(transcriptPatientLabel('Inbound caller'), 'Caller');
  assert.equal(transcriptPatientLabel('Inbound +1 555 010 0000'), 'Caller');
  assert.equal(transcriptPatientLabel('+15550100000'), 'Caller');
});
