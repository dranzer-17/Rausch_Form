import { Ellipsis, Inbox, Plus } from "lucide-react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import LeadCard from "@/components/crm/LeadCard";
import type { ColumnTheme } from "@/components/crm/column-themes";
import { toColumnDndId, toLeadDndId } from "@/components/crm/dnd-utils";
import { Lead, QueueStatus } from "@/types/lead";

interface KanbanColumnProps {
  theme: ColumnTheme;
  status: QueueStatus;
  leads: Lead[];
  onCardClick: (lead: Lead) => void;
}

export default function KanbanColumn({ theme, status, leads, onCardClick }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: toColumnDndId(status),
    data: { type: "column", status },
  });

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-[#edeef1] md:min-h-[520px]">
      <div className="flex items-center justify-between px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400" aria-hidden>
            ::
          </span>
          <h2 className={`rounded-md px-2 py-1 text-xs font-semibold ${theme.bandBg} ${theme.bandText}`}>
            {theme.title}
          </h2>
          <span className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums ${theme.countBg} ${theme.countText}`}>
            {leads.length}
          </span>
        </div>

        <div className="flex items-center gap-1 text-slate-500">
          <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-white/70" aria-label="Column menu">
            <Ellipsis className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-white/70" aria-label="Add item">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-2.5 px-2.5 pb-2.5 transition ${theme.columnBg} ${isOver ? "ring-2 ring-slate-400/40" : ""}`}
      >
        <SortableContext
          items={leads.map((lead) => toLeadDndId(lead.id))}
          strategy={verticalListSortingStrategy}
        >
          {leads.length > 0 ? (
            leads.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                status={status}
                theme={theme}
                onClick={() => onCardClick(lead)}
              />
            ))
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-slate-300">
              <Inbox className="h-7 w-7" strokeWidth={1.5} />
              <p className="text-xs font-medium text-slate-400">No leads</p>
            </div>
          )}
        </SortableContext>
      </div>
    </section>
  );
}
