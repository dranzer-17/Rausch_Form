import { Inbox } from "lucide-react";
import LeadCard from "@/components/crm/LeadCard";
import type { ColumnTheme } from "@/components/crm/column-themes";
import { Lead, QueueStatus } from "@/types/lead";

interface KanbanColumnProps {
  theme: ColumnTheme;
  status: QueueStatus;
  leads: Lead[];
  onCardClick: (lead: Lead) => void;
}

export default function KanbanColumn({ theme, status, leads, onCardClick }: KanbanColumnProps) {
  return (
    <section className={`flex flex-col overflow-hidden rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.07)] md:min-h-[420px]`}>
      {/* Column header — accent bar top + white title row */}
      <div className={`h-1 w-full ${theme.accentBar}`} aria-hidden />
      <div className="flex items-center justify-between bg-white px-4 py-3 shadow-[0_1px_0_rgba(0,0,0,0.06)]">
        <h2 className="text-sm font-bold tracking-tight text-zinc-800">{theme.title}</h2>
        <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-2 text-xs font-bold tabular-nums ${theme.countBg} ${theme.countText}`}>
          {leads.length}
        </span>
      </div>

      {/* Cards area */}
      <div className={`flex flex-1 flex-col gap-2 p-2.5 ${theme.columnBg}`}>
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
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-zinc-300">
            <Inbox className="h-7 w-7" strokeWidth={1.5} />
            <p className="text-xs font-medium text-zinc-400">No leads</p>
          </div>
        )}
      </div>
    </section>
  );
}
