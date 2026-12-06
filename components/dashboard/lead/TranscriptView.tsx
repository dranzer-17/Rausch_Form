'use client';

import { useState } from 'react';
import type { TranscriptMessage } from '../dashboard-data';
import { transcriptOffset } from './lead-format';
import './lead.css';

/** Lines shown before the transcript folds behind "Show full transcript". */
const FOLDED_LINES = 6;

/**
 * The call as a chat (AI agent left, patient right) when a full transcript was
 * saved. Older calls only have the AI summary, so that is shown instead.
 */
export function TranscriptView({ messages, summary, durationLabel }: { messages: TranscriptMessage[] | null; summary: string | null; durationLabel: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!messages?.length) {
    const text = summary?.trim();
    return <section className="transcript-view" aria-label="Transcript">
      <header className="transcript-head"><h3>Transcript</h3><span>{durationLabel}</span></header>
      <p className="transcript-summary">{text || 'Nothing was saved for this call.'}</p>
      <p className="transcript-note">{text ? 'Full transcript not saved for this call. The AI summary is shown instead.' : 'No transcript or AI summary was saved for this call.'}</p>
    </section>;
  }
  const folded = !expanded && messages.length > FOLDED_LINES;
  const shown = folded ? messages.slice(0, FOLDED_LINES) : messages;
  return <section className="transcript-view" aria-label="Transcript">
    <header className="transcript-head"><h3>Transcript</h3><span>{folded ? `Showing ${FOLDED_LINES} of ${messages.length} lines` : `${messages.length} lines`} · {durationLabel}</span></header>
    <ol className={`transcript-chat${folded ? ' is-folded' : ''}`}>
      {shown.map((message, index) => {
        const offset = transcriptOffset(message.at_seconds);
        const speaker = message.role === 'agent' ? 'AI agent' : 'Patient';
        return <li className={`transcript-bubble ${message.role}`} key={index}>
          <small>{speaker}{offset && ` · ${offset}`}</small>{message.text}
        </li>;
      })}
    </ol>
    {messages.length > FOLDED_LINES && <button className="transcript-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>
      {expanded ? 'Show less' : 'Show full transcript'} <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
    </button>}
  </section>;
}
