'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { LEAD_STAGES, type LeadStage } from '../dashboard-data';
import { ChevronIcon } from '../dashboard-controls';
import { StatusGlyph, statusMeta } from '../ui';

const SHORT_LABEL: Record<LeadStage, string> = { new: 'New', cadence: 'Cadence', attention: 'Attention', booked: 'Booked', closed: 'Closed' };

/** Status filter: pick any number of stages; none picked = every stage. */
export function StatusMultiSelect({ value, onChange }: { value: LeadStage[]; onChange: (stages: LeadStage[]) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);

  const toggle = (stage: LeadStage) => onChange(LEAD_STAGES.filter((item) => (item === stage) !== value.includes(item)));
  const label = value.length ? LEAD_STAGES.filter((stage) => value.includes(stage)).map((stage) => SHORT_LABEL[stage]).join(', ') : 'All statuses';

  return <div className="status-filter" ref={root}>
    <button type="button" className={`fbtn ${value.length ? 'on' : ''}`} aria-haspopup="true" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setOpen((current) => !current)}>
      <em>Status:</em><span className="fbtn-value">{label}</span>{value.length > 0 && <span className="fbtn-count">{value.length}</span>}<ChevronIcon open={open} />
    </button>
    {open && <div className="filter-popover status-popover" id={listId} role="group" aria-label="Statuses">
      {LEAD_STAGES.map((stage) => <label key={stage} className={stage}>
        <input type="checkbox" checked={value.includes(stage)} onChange={() => toggle(stage)} />
        <StatusGlyph stage={stage} size="compact" />{statusMeta[stage].label}
      </label>)}
      <button type="button" className="text-button" disabled={!value.length} onClick={() => onChange([])}>Show all statuses</button>
    </div>}
  </div>;
}
