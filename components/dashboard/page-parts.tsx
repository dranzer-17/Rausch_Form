// Small building blocks shared by the shell pages and the paged page components
// (Home Today's Work, Review Queue, Calls). Presentational only.
import type { ReactNode } from 'react';
import { clinicDateKey, clinicDateTime, clinicTime } from './display';

export function Skeleton({ w = '100%', h = 14 }: { w?: string; h?: number }) {
  return <span className="skeleton" style={{ width: w, height: h }} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return <div className="skeleton-rows" aria-busy="true">{Array.from({ length: rows }).map((_, index) =>
    <div className="skeleton-row" key={index}>
      <Skeleton w="104px" h={26} />
      <div className="skeleton-row-text"><Skeleton w="38%" h={15} /><Skeleton w="58%" /></div>
      <Skeleton w="88px" />
    </div>)}</div>;
}

export function DataTable({ heads, children, className }: { heads: string[]; children: ReactNode; className?: string }) {
  return <div className={className ? `table-scroll ${className}` : 'table-scroll'}><table><thead><tr>{heads.map((head, index) => <th key={`${head}-${index}`}>{head}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}

export function ForwardIcon() {
  return <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10h14m-5-5 5 5-5 5" /></svg>;
}

/** Time alone for today (clinic day), otherwise date and time: a step due tomorrow must not read as today. */
export function stamp(value: string | null | undefined) {
  if (!value) return '—';
  const key = clinicDateKey(value);
  return key !== '' && key === clinicDateKey(new Date()) ? clinicTime(value) : clinicDateTime(value);
}

/** '(949) 555-0100' for a US number; anything else is shown as stored. */
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return local.length === 10 ? `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}` : phone;
}
