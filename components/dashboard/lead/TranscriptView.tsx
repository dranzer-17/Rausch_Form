'use client';

import { Fragment, useMemo, useState } from 'react';
import type { TranscriptMessage } from '../dashboard-data';
import { isTruncatedMarker, transcriptOffset } from './lead-format';
import { highlightParts, matchLines } from './transcript-search';
import './lead.css';

/** Lines shown before the transcript folds behind "Show full transcript". */
const FOLDED_LINES = 6;

type Props = {
  messages: TranscriptMessage[] | null;
  summary: string | null;
  durationLabel: string;
  /** Who the patient side is shown as: a first name, or 'Caller'. */
  patientLabel: string;
  /** Search text to open with (e.g. from a deep link). */
  initialQuery?: string;
};

/**
 * The call as a chat (AI agent left, patient right) when a full transcript was
 * saved, with search across every line. Older calls only have the AI summary,
 * so that is shown instead.
 */
export function TranscriptView({ messages, summary, durationLabel, patientLabel, initialQuery = '' }: Props) {
  if (!messages?.length) return <SummaryFallback summary={summary} durationLabel={durationLabel} />;
  return <TranscriptChat messages={messages} durationLabel={durationLabel} patientLabel={patientLabel} initialQuery={initialQuery} />;
}

function SummaryFallback({ summary, durationLabel }: { summary: string | null; durationLabel: string }) {
  const text = summary?.trim();
  return <section className="transcript-view" aria-label="Transcript">
    <header className="transcript-head"><h3>Transcript</h3><span>{durationLabel}</span></header>
    <p className="transcript-summary">{text || 'Nothing was saved for this call.'}</p>
    <p className="transcript-note">{text ? 'Full transcript not saved for this call. The AI summary is shown instead.' : 'No transcript or AI summary was saved for this call.'}</p>
  </section>;
}

function TranscriptChat({ messages, durationLabel, patientLabel, initialQuery }: { messages: TranscriptMessage[]; durationLabel: string; patientLabel: string; initialQuery: string }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const searching = query.trim().length > 0;
  const hits = useMemo(() => new Set(matchLines(messages, query)), [messages, query]);
  // A search always looks at every line; clearing it brings back the fold the user had.
  const folded = !searching && !expanded && messages.length > FOLDED_LINES;
  const shown = folded ? messages.slice(0, FOLDED_LINES) : messages;
  const lineCount = folded ? `Showing ${FOLDED_LINES} of ${messages.length} lines` : `${messages.length} ${messages.length === 1 ? 'line' : 'lines'}`;

  return <section className="transcript-view" aria-label="Transcript">
    <header className="transcript-head">
      <h3>Transcript</h3>
      <span>{lineCount} · {durationLabel}</span>
      <label className="activity-search transcript-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" aria-label="Search transcript" placeholder="Search transcript" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
    </header>
    {searching && <p className="transcript-matches" role="status">
      <span>{hits.size ? `${hits.size} ${hits.size === 1 ? 'match' : 'matches'}` : 'No lines match'}</span>
      <button type="button" className="transcript-clear" onClick={() => setQuery('')}>Clear</button>
    </p>}
    <ol className={`transcript-chat${folded ? ' is-folded' : ''}`}>
      {shown.map((message, index) => <TranscriptBubble key={index} message={message} patientLabel={patientLabel} query={hits.has(index) ? query : ''} />)}
    </ol>
    {!searching && messages.length > FOLDED_LINES && <button className="transcript-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>
      {expanded ? 'Show less' : 'Show full transcript'} <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
    </button>}
  </section>;
}

/** One line of the call; `query` is set only on matching lines, which get <mark> highlights. */
function TranscriptBubble({ message, patientLabel, query }: { message: TranscriptMessage; patientLabel: string; query: string }) {
  if (isTruncatedMarker(message)) return <li className="transcript-note">The rest of this long call was not saved.</li>;
  const offset = transcriptOffset(message.at_seconds);
  const speaker = message.role === 'agent' ? 'AI agent' : patientLabel;
  const parts = query ? highlightParts(message.text, query) : [{ text: message.text, hit: false }];
  return <li className={`transcript-bubble ${message.role}${query ? ' is-match' : ''}`}>
    <small>{speaker}{offset && ` · ${offset}`}</small>
    <span dir="auto">{parts.map((part, index) => <Fragment key={index}>{part.hit ? <mark>{part.text}</mark> : part.text}</Fragment>)}</span>
  </li>;
}
