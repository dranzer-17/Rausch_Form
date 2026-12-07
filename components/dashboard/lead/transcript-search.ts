// Pure helpers for searching a call transcript (no React, no DOM), so they can be
// unit-tested with node:test. Matching is plain text, case-insensitive, and never
// builds a RegExp, so characters such as ( ) * ? in a query are taken literally.
import type { TranscriptMessage } from '../dashboard-data.ts';
import { isTruncatedMarker } from './lead-format.ts';

export type HighlightPart = { text: string; hit: boolean };

function needle(query: string) {
  return query.trim().toLowerCase();
}

/** Indexes of the transcript lines that contain the query; empty for a blank query. */
export function matchLines(messages: TranscriptMessage[], query: string): number[] {
  const search = needle(query);
  if (!search) return [];
  const hits: number[] = [];
  messages.forEach((message, index) => {
    if (!isTruncatedMarker(message) && message.text.toLowerCase().includes(search)) hits.push(index);
  });
  return hits;
}

/**
 * Splits `text` into plain and matching parts, in order, for <mark> highlighting.
 * Joining every part's text gives back `text` unchanged (original casing kept).
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const search = needle(query);
  if (!search) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  // Lower-casing can change length for a few scripts (e.g. 'İ'); fall back to no highlight
  // rather than cut the line at the wrong place.
  if (lower.length !== text.length) return [{ text, hit: false }];
  const parts: HighlightPart[] = [];
  let from = 0;
  for (let at = lower.indexOf(search); at !== -1; at = lower.indexOf(search, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + search.length), hit: true });
    from = at + search.length;
  }
  if (from < text.length || parts.length === 0) parts.push({ text: text.slice(from), hit: false });
  return parts;
}
