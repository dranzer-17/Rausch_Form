"use client";

import { Inbox } from "lucide-react";
import { format } from "date-fns";
import { useDroppable } from "@dnd-kit/core";
import type { OutreachRecord } from "@/types/outreach";

export const DISMISSED_COLUMN_ID = "column-dismissed";

const STATUS_LABELS: Record<string, string> = {
  declined: "Declined",
  no_answer: "No Answer",
};

interface OutreachDismissedColumnProps {
  records: OutreachRecord[];
  onCardClick: (record: OutreachRecord) => void;
}

export default function OutreachDismissedColumn({ records, onCardClick }: OutreachDismissedColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: DISMISSED_COLUMN_ID,
    data: { type: "column", status: "dismissed" },
  });

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-[#edeef1] md:min-h-[520px]">
      <div className="flex items-center justify-between px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400" aria-hidden>::</span>
          <h2 className="rounded-md px-2 py-1 text-xs font-semibold bg-rose-50 text-rose-700">
            Dismissed
          </h2>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums bg-slate-200 text-slate-700">
            {records.length}
          </span>
        </div>
      </div>

      <div ref={setNodeRef} className={`flex flex-1 flex-col gap-2.5 px-2.5 pb-2.5 bg-[#edeef1] transition ${isOver ? "ring-2 ring-rose-400/40" : ""}`}>
        {records.length > 0 ? (
          records.map((record) => (
            <article
              key={record.id}
              onClick={() => onCardClick(record)}
              className="cursor-pointer overflow-hidden rounded-lg border border-slate-100/90 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.05)] transition-all hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)]"
            >
              <div className="flex items-center justify-between border-b border-slate-100/50 px-4 py-2 bg-rose-50">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-rose-700">
                  {STATUS_LABELS[record.status] ?? record.status}
                </span>
                <time className="text-[10px] font-semibold text-zinc-400">
                  {record.created_at && !isNaN(new Date(record.created_at).getTime())
                    ? format(new Date(record.created_at), "MMM d, yyyy")
                    : "—"}
                </time>
              </div>
              <div className="space-y-1.5 px-4 py-3">
                <h3 className="text-sm font-bold leading-snug tracking-tight text-zinc-900">
                  {record.name}
                </h3>
                {record.email_address ? (
                  <p className="truncate text-xs text-slate-500">{record.email_address}</p>
                ) : null}
                {record.phone_number ? (
                  <p className="text-xs text-slate-500">{record.phone_number}</p>
                ) : null}
              </div>
            </article>
          ))
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-slate-300">
            <Inbox className="h-7 w-7" strokeWidth={1.5} />
            <p className="text-xs font-medium text-slate-400">No leads</p>
          </div>
        )}
      </div>
    </section>
  );
}
