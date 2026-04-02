import { AlertCircle, Clock, CheckCircle2 } from "lucide-react";
import { Lead, LeadGroups } from "@/types/lead";

interface ActionBarProps {
  groups: LeadGroups;
}

function getUrgentLeads(groups: LeadGroups): Lead[] {
  return [
    ...groups.new.filter((lead) => lead.call_attempts === 0),
    ...groups.manual_follow_up,
  ];
}

function getNeedsActionLeads(groups: LeadGroups): Lead[] {
  const now = Date.now();
  const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;
  return groups.in_progress.filter((lead) => {
    const lastCalled = lead.last_called_at ? new Date(lead.last_called_at).getTime() : 0;
    return lastCalled < oneWeekAgo || lead.call_attempts > 3;
  });
}

function getRecentlyUpdated(groups: LeadGroups): Lead[] {
  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const allLeads = [...groups.new, ...groups.in_progress, ...groups.complete, ...groups.manual_follow_up];
  return allLeads
    .filter((lead) => new Date(lead.updated_at).getTime() > oneDayAgo)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 3);
}

export default function ActionBar({ groups }: ActionBarProps) {
  const urgent = getUrgentLeads(groups);
  const needsAction = getNeedsActionLeads(groups);
  const recentlyUpdated = getRecentlyUpdated(groups);

  const hasItems = urgent.length > 0 || needsAction.length > 0 || recentlyUpdated.length > 0;

  if (!hasItems) return null;

  return (
    <div className="border-b border-slate-200/60 bg-gradient-to-r from-slate-50/50 to-white/50 px-6 py-4 backdrop-blur-sm">
      <div className="mx-auto max-w-[1600px]">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-500">
          📍 Quick Actions
        </h3>

        <div className="flex flex-wrap gap-2.5">
          {/* Urgent */}
          {urgent.length > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-red-200/50 bg-red-50/60 px-3.5 py-2 text-xs font-medium text-red-700 shadow-sm transition-all hover:shadow-md">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
              <strong>{urgent.length}</strong> urgent
            </div>
          )}

          {/* Needs Action */}
          {needsAction.length > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/50 bg-amber-50/60 px-3.5 py-2 text-xs font-medium text-amber-700 shadow-sm transition-all hover:shadow-md">
              <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
              <strong>{needsAction.length}</strong> need follow-up
            </div>
          )}

          {/* Recently Updated */}
          {recentlyUpdated.length > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/50 bg-emerald-50/60 px-3.5 py-2 text-xs font-medium text-emerald-700 shadow-sm transition-all hover:shadow-md">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
              <strong>{recentlyUpdated.length}</strong> updated today
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
