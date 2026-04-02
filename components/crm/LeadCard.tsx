import { format } from "date-fns";
import { MapPin, Phone } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ColumnTheme } from "@/components/crm/column-themes";
import { toLeadDndId } from "@/components/crm/dnd-utils";
import { Lead, QueueStatus } from "@/types/lead";

interface LeadCardProps {
  lead: Lead;
  status: QueueStatus;
  theme: ColumnTheme;
  onClick: () => void;
}

interface LeadCardVisualProps {
  lead: Lead;
  status: QueueStatus;
  theme: ColumnTheme;
  className?: string;
  onClick?: () => void;
}

function LeadCardVisual({ lead, status, theme, className = "", onClick }: LeadCardVisualProps) {
  const service = lead.service_of_interest?.trim() || "General Inquiry";

  return (
    <article
      className={`group overflow-hidden rounded-lg border border-slate-100/90 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.05)] transition-all duration-150 hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] ${theme.cardBorder} ${className}`}
      onClick={onClick}
    >
      {/* Service band - tinted header strip */}
      <div className={`flex items-center justify-between border-b border-slate-100/50 px-4 py-2 ${theme.bandBg}`}>
        <span className={`text-[10px] font-bold uppercase tracking-[0.15em] ${theme.bandText}`}>
          {service}
        </span>
        <time className="text-[10px] font-semibold text-zinc-400" dateTime={lead.created_at}>
          {format(new Date(lead.created_at), "MMM d, yyyy")}
        </time>
      </div>

      {/* Card body */}
      <div className="space-y-3 px-4 py-3">
        {/* Patient name */}
        <h3 className="text-sm font-bold leading-snug tracking-tight text-zinc-900 group-hover:text-[#003b95] transition-colors">
          {lead.full_name}
        </h3>

        {/* Email */}
        {lead.email ? (
          <p className="mt-0.5 truncate text-xs text-slate-500">{lead.email}</p>
        ) : null}

        {/* Location + phone */}
        <div className="flex flex-col gap-1.5 border-t border-slate-100/50 pt-2">
          {lead.preferred_location ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} />
              {lead.preferred_location}
            </span>
          ) : null}
          {lead.phone ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} />
              {lead.phone}
            </span>
          ) : null}
        </div>

        {/* Footer: call attempts / follow-up flag */}
        {(lead.call_attempts > 0 || status === "manual_follow_up") ? (
          <div className="flex flex-wrap gap-2 border-t border-slate-100/50 pt-2">
            {lead.call_attempts > 0 ? (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}>
                {lead.call_attempts} call{lead.call_attempts > 1 ? "s" : ""}
              </span>
            ) : null}
            {status === "manual_follow_up" ? (
              <span className="inline-flex items-center rounded-full bg-rose-50/70 px-2.5 py-1 text-[10px] font-semibold text-rose-700 border border-rose-200/50">
                ⚠ Manual action needed
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function LeadCard({ lead, status, theme, onClick }: LeadCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: toLeadDndId(lead.id),
    data: {
      type: "lead",
      leadId: lead.id,
      status,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? "opacity-25" : ""}
      {...attributes}
      {...listeners}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
      }}
    >
      <LeadCardVisual
        lead={lead}
        status={status}
        theme={theme}
        className="cursor-pointer transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(0,59,149,0.12)]"
        onClick={() => {
          if (!isDragging) onClick();
        }}
      />
    </div>
  );
}

interface LeadCardOverlayProps {
  lead: Lead;
  status: QueueStatus;
  theme: ColumnTheme;
}

export function LeadCardOverlay({ lead, status, theme }: LeadCardOverlayProps) {
  return (
    <LeadCardVisual
      lead={lead}
      status={status}
      theme={theme}
      className="w-[310px] max-w-[80vw] cursor-grabbing opacity-95 shadow-[0_18px_42px_rgba(0,35,89,0.28)]"
    />
  );
}
