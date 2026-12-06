import type { CallOutcome, CallOutcomeLabel } from '../dashboard-data';
import { OUTCOME_TONE } from './lead-format';

/** Plain call result chip: Booked, Rescheduled, Cancelled, No answer, Needs staff or Answered. */
export function OutcomeChip({ outcome, label }: { outcome: CallOutcome; label: CallOutcomeLabel }) {
  return <span className={`outcome-chip ${OUTCOME_TONE[outcome]}`}><i aria-hidden="true" />{label}</span>;
}
