import type { CallSession } from '../dashboard-data';
import { callBanner, callClock } from './lead-format';
import { TranscriptView } from './TranscriptView';
import './lead.css';

/** Facts longer than this (a reason, a note) take the full card width. */
const LONG_FACT = 40;

const BANNER_ICON = { booked: '✓', rescheduled: '↻', cancelled: '×' } as const;

/**
 * One call: a summary card with the key facts first, then the transcript.
 * The AI summary is shown once: in the card when a full transcript exists,
 * otherwise in the transcript area as its fallback.
 */
export function CallDetail({ call, patientLabel }: { call: CallSession; patientLabel: string }) {
  const banner = callBanner(call);
  const hasTranscript = Boolean(call.transcript?.length);
  const showCard = call.facts.length > 0 || (hasTranscript && Boolean(call.summary));
  return <div className="call-detail">
    {showCard && <section className={`call-facts${banner.tone ? ` ${banner.tone}` : ''}`} aria-label="Call summary">
      <h3>{banner.tone && <span aria-hidden="true">{BANNER_ICON[banner.tone]}</span>}{banner.title}</h3>
      {call.facts.length > 0 && <dl>{call.facts.map((fact) => <div className={fact.value.length > LONG_FACT ? 'wide' : undefined} key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
      {hasTranscript && call.summary && <p>{call.summary}</p>}
    </section>}
    <TranscriptView messages={call.transcript} summary={call.summary} durationLabel={callClock(call.duration_seconds)} patientLabel={patientLabel} />
  </div>;
}
