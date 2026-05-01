"use client";

import {
  closestCenter,
  DndContext,
  DragCancelEvent,
  DragEndEvent,
  DragOverlay,
  DragOverEvent,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CrmTopBar from "@/components/crm/CrmTopBar";
import CalendarView from "@/components/crm/CalendarView";
import KanbanColumn from "@/components/crm/KanbanColumn";
import {
  DND_COLUMN_PREFIX,
  DND_LEAD_PREFIX,
  fromLeadDndId,
  reconcileWithPendingMoves,
  findLeadStatus,
} from "@/components/crm/dnd-utils";
import LeadDetailModal from "@/components/crm/LeadDetailModal";
import { COLUMN_ORDER, COLUMN_THEMES } from "@/components/crm/column-themes";
import { LeadCardOverlay } from "@/components/crm/LeadCard";
import { CallDirection, Lead, LeadGroups, LeadStats, QueueStatus } from "@/types/lead";
import type { DashboardViewMode } from "@/components/crm/CrmTopBar";

type ToastInfo = { title: string; sub: string; accent: string; icon: "move" | "check" | "save" };

const STATUS_ACCENT: Record<QueueStatus, string> = {
  new: "#94a3b8",
  in_progress: "#fb923c",
  message_sent: "#0ea5e9",
  manual_follow_up: "#10b981",
  complete: "#8b5cf6",
};

interface KanbanBoardProps {
  initialGroups: LeadGroups;
  initialError?: string | null;
}

function deriveStats(g: LeadGroups): LeadStats {
  const all = [...g.new, ...g.in_progress, ...g.message_sent, ...g.complete, ...g.manual_follow_up];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return {
    total: all.length,
    new: g.new.length,
    in_progress: g.in_progress.length,
    message_sent: g.message_sent.length,
    complete: g.complete.length,
    manual_follow_up: g.manual_follow_up.length,
    today: all.filter((l) => new Date(l.created_at) >= todayStart).length,
  };
}

async function updateLeadStatusRequest(
  id: string,
  status: QueueStatus,
  direction: CallDirection,
): Promise<Lead> {
  const body =
    direction === "inbound"
      ? { queue_status: status, table: "inbound_calls" as const }
      : { queue_status: status };

  const res = await fetch(`/api/leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error("Status update failed");
  }

  return (await res.json()) as Lead;
}

function getTargetStatus(event: DragEndEvent): QueueStatus | null {
  const overData = event.over?.data.current as { status?: QueueStatus } | undefined;
  if (overData?.status) return overData.status;

  const overId = String(event.over?.id ?? "");
  if (overId.startsWith(DND_COLUMN_PREFIX)) {
    return overId.slice(DND_COLUMN_PREFIX.length) as QueueStatus;
  }

  return null;
}

function findLeadById(groups: LeadGroups, leadId: string): Lead | null {
  for (const status of COLUMN_ORDER) {
    const found = groups[status].find((lead) => lead.id === leadId);
    if (found) return found;
  }

  return null;
}

function resolveStatusFromDndId(groups: LeadGroups, dndId: string): QueueStatus | null {
  if (dndId.startsWith(DND_COLUMN_PREFIX)) {
    return dndId.slice(DND_COLUMN_PREFIX.length) as QueueStatus;
  }

  if (dndId.startsWith(DND_LEAD_PREFIX)) {
    return findLeadStatus(groups, fromLeadDndId(dndId));
  }

  return null;
}

function mergeUpdatedLead(groups: LeadGroups, updatedLead: Lead, status: QueueStatus): LeadGroups {
  let wasUpdated = false;
  const next = { ...groups };

  for (const column of COLUMN_ORDER) {
    next[column] = groups[column].map((lead) => {
      if (lead.id !== updatedLead.id) return lead;
      wasUpdated = true;
      return { ...lead, ...updatedLead, queue_status: status };
    });
  }

  if (!wasUpdated) {
    next[status] = [{ ...updatedLead, queue_status: status }, ...next[status]];
  }

  return next;
}

export default function KanbanBoard({ initialGroups, initialError = null }: KanbanBoardProps) {
  const [groups, setGroups] = useState<LeadGroups>(initialGroups);
  const [direction, setDirection] = useState<CallDirection>("outbound");
  const [viewMode, setViewMode] = useState<DashboardViewMode>("kanban");
  const stats = useMemo(() => deriveStats(groups), [groups]);
  const [activeMobileStatus, setActiveMobileStatus] = useState<QueueStatus>(COLUMN_ORDER[0]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [toast, setToast] = useState<ToastInfo | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const pendingMovesRef = useRef<Map<string, QueueStatus>>(new Map());
  const dragStartGroupsRef = useRef<LeadGroups | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const visibleColumnOrder: QueueStatus[] = direction === "inbound"
    ? ["manual_follow_up", "complete"]
    : COLUMN_ORDER;

  const refreshData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const bust = `?t=${Date.now()}`;
      const res = await fetch(`/api/leads${bust}&direction=${direction}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Fetch failed");
      const incoming = (await res.json()) as LeadGroups;
      setGroups((current) => reconcileWithPendingMoves(current, incoming, pendingMovesRef.current));
      setError(null);
    } catch {
      setError("Unable to load leads. Please retry.");
    } finally {
      if (manual) setIsRefreshing(false);
    }
  }, [direction]);

  // Immediate mount fetch + on direction change
  useEffect(() => {
    setSelectedLead(null);
    setError(null);
    setActiveMobileStatus(direction === "inbound" ? "manual_follow_up" : COLUMN_ORDER[0]);
    refreshData(false).catch(console.error);
  }, [direction, refreshData]);

  // Listen for cross-window lead creation events (emitted by InquiryForm)
  useEffect(() => {
    const handler = () => {
      void refreshData(false);
    };
    try {
      window.addEventListener("lead:created", handler);
    } catch {
      // ignore during SSR
    }

    return () => {
      try {
        window.removeEventListener("lead:created", handler);
      } catch {}
    };
  }, [refreshData]);

  useEffect(() => {
    const id = setInterval(() => refreshData(false).catch(console.error), 30000);
    return () => clearInterval(id);
  }, [refreshData]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const handleDragStart = (event: DragStartEvent) => {
    const activeId = String(event.active.id);
    if (!activeId.startsWith(DND_LEAD_PREFIX)) return;

    setActiveLeadId(fromLeadDndId(activeId));
    dragStartGroupsRef.current = groups;
  };

  const handleDragCancel = (_event: DragCancelEvent) => {
    if (dragStartGroupsRef.current) {
      setGroups(dragStartGroupsRef.current);
    }
    dragStartGroupsRef.current = null;
    setActiveLeadId(null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const over = event.over;
    if (!over) return;

    const activeId = String(event.active.id);
    if (!activeId.startsWith(DND_LEAD_PREFIX)) return;

    const draggedLeadId = fromLeadDndId(activeId);
    const overId = String(over.id);

    setGroups((current) => {
      const sourceStatus = findLeadStatus(current, draggedLeadId);
      const targetStatus = resolveStatusFromDndId(current, overId);
      if (!sourceStatus || !targetStatus) return current;

      const sourceItems = current[sourceStatus];
      const sourceIndex = sourceItems.findIndex((lead) => lead.id === draggedLeadId);
      if (sourceIndex < 0) return current;

      if (sourceStatus === targetStatus) {
        if (!overId.startsWith(DND_LEAD_PREFIX)) return current;

        const overLeadId = fromLeadDndId(overId);
        const overIndex = sourceItems.findIndex((lead) => lead.id === overLeadId);
        if (overIndex < 0 || overLeadId === draggedLeadId || sourceIndex === overIndex) return current;

        return {
          ...current,
          [sourceStatus]: arrayMove(sourceItems, sourceIndex, overIndex),
        };
      }

      const draggedLead = sourceItems[sourceIndex];
      const sourceNext = sourceItems.filter((lead) => lead.id !== draggedLeadId);
      const targetItems = current[targetStatus];
      const overLeadId = overId.startsWith(DND_LEAD_PREFIX) ? fromLeadDndId(overId) : null;

      let insertIndex = targetItems.length;
      if (overLeadId) {
        const overIndex = targetItems.findIndex((lead) => lead.id === overLeadId);
        if (overIndex >= 0) {
          const isBelowOverItem =
            event.active.rect.current.translated != null &&
            event.active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
          insertIndex = overIndex + (isBelowOverItem ? 1 : 0);
        }
      }

      const targetNext = [...targetItems];
      targetNext.splice(insertIndex, 0, {
        ...draggedLead,
        queue_status: targetStatus,
        updated_at: new Date().toISOString(),
      });

      return {
        ...current,
        [sourceStatus]: sourceNext,
        [targetStatus]: targetNext,
      };
    });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const initialGroups = dragStartGroupsRef.current;
    const activeId = String(event.active.id);
    const leadId = activeId.startsWith(DND_LEAD_PREFIX) ? fromLeadDndId(activeId) : null;
    const fallbackTarget = getTargetStatus(event);

    dragStartGroupsRef.current = null;
    setActiveLeadId(null);

    if (!leadId || !initialGroups) return;

    if (!event.over) {
      setGroups(initialGroups);
      return;
    }

    const sourceStatus = findLeadStatus(initialGroups, leadId);
    const targetStatus =
      resolveStatusFromDndId(groups, String(event.over.id)) ?? fallbackTarget;

    if (!sourceStatus || !targetStatus) {
      setGroups(initialGroups);
      return;
    }

    if (sourceStatus === targetStatus) return;

    pendingMovesRef.current.set(leadId, targetStatus);
    setError(null);

    try {
      const updated = await updateLeadStatusRequest(leadId, targetStatus, direction);
      pendingMovesRef.current.delete(leadId);
      setGroups((current) => mergeUpdatedLead(current, updated, targetStatus));
      setToast({ title: `Moved to ${COLUMN_THEMES[targetStatus].title}`, sub: "Lead status updated", accent: STATUS_ACCENT[targetStatus], icon: "move" });
    } catch {
      pendingMovesRef.current.delete(leadId);
      setGroups(initialGroups);
      setError("Status update failed. Move was rolled back.");
    }
  };

  const activeLead = activeLeadId ? findLeadById(groups, activeLeadId) : null;
  const activeLeadStatus = activeLeadId ? findLeadStatus(groups, activeLeadId) : null;

  const markComplete = async (notes: string) => {
    if (!selectedLead || selectedLead.queue_status !== "manual_follow_up") return;
    const prev = groups;
    const optimistic: Lead = { ...selectedLead, queue_status: "complete", notes, updated_at: new Date().toISOString() };
    pendingMovesRef.current.set(selectedLead.id, "complete");
    setIsSaving(true);
    setGroups((cur) => ({
      ...cur,
      manual_follow_up: cur.manual_follow_up.filter((l) => l.id !== selectedLead.id),
      complete: [optimistic, ...cur.complete],
    }));
    try {
      const body =
        direction === "inbound"
          ? { queue_status: "complete" as const, notes, table: "inbound_calls" as const }
          : { queue_status: "complete" as const, notes };
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Update failed");
      pendingMovesRef.current.delete(selectedLead.id);
      setToast({ title: "Marked Complete", sub: "Lead moved to complete", accent: STATUS_ACCENT.complete, icon: "check" });
      setSelectedLead(null);
      await refreshData(false);
    } catch {
      pendingMovesRef.current.delete(selectedLead.id);
      setGroups(prev);
      setError("Update failed. Data restored.");
    } finally {
      setIsSaving(false);
    }
  };

  const saveLeadNotes = async (notes: string) => {
    if (!selectedLead) return;

    const previousLead = selectedLead;
    const optimisticLead: Lead = {
      ...selectedLead,
      notes,
      updated_at: new Date().toISOString(),
    };

    setIsSavingNotes(true);
    setSelectedLead(optimisticLead);
    setGroups((current) => mergeUpdatedLead(current, optimisticLead, optimisticLead.queue_status));

    try {
      const body =
        direction === "inbound"
          ? { notes, table: "inbound_calls" as const }
          : { notes };

      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error("Notes update failed");

      const updated = (await res.json()) as Lead;
      setSelectedLead(updated);
      setGroups((current) => mergeUpdatedLead(current, updated, updated.queue_status));
      setToast({ title: "Notes Saved", sub: "Changes have been saved", accent: "#003B95", icon: "save" });
      setError(null);
    } catch {
      setSelectedLead(previousLead);
      setGroups((current) => mergeUpdatedLead(current, previousLead, previousLead.queue_status));
      setError("Unable to save notes. Please retry.");
    } finally {
      setIsSavingNotes(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f0f4f8]">
      <CrmTopBar
        stats={stats}
        isRefreshing={isRefreshing}
        onRefresh={() => refreshData(true)}
        direction={direction}
        onDirectionChange={setDirection}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {error ? (
        <div className="mx-4 mt-4 rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm text-zinc-800 md:mx-6">
          <div className="flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => refreshData(true)}
              className="rounded-full bg-rausch-orange px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-500"
            >
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {viewMode === "kanban" ? (
        <DndContext
          collisionDetection={closestCenter}
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragCancel={handleDragCancel}
          onDragOver={handleDragOver}
          onDragEnd={(event) => { void handleDragEnd(event); }}
        >
          <div className="flex-1 px-3 py-5 pb-24 md:px-6 md:py-6 md:pb-6">
            <div className="mx-auto max-w-[1600px]">
              {/* Mobile: single active phase column */}
              <div className="md:hidden">
                <KanbanColumn
                  theme={COLUMN_THEMES[activeMobileStatus]}
                  status={activeMobileStatus}
                  leads={groups[activeMobileStatus]}
                  onCardClick={setSelectedLead}
                />
              </div>

              {/* Desktop: horizontal scrolling row — all columns in one line */}
              <div className="hidden md:flex md:gap-4 md:overflow-x-auto md:pb-2">
                {visibleColumnOrder.map((status: QueueStatus) => (
                  <div key={status} className="min-w-[240px] flex-1">
                    <KanbanColumn
                      theme={COLUMN_THEMES[status]}
                      status={status}
                      leads={groups[status]}
                      onCardClick={setSelectedLead}
                    />
                  </div>
                ))}
              </div>
            </div>

          </div>

          <DragOverlay dropAnimation={null}>
            {activeLead && activeLeadStatus ? (
              <LeadCardOverlay
                lead={activeLead}
                status={activeLeadStatus}
                theme={COLUMN_THEMES[activeLeadStatus]}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="flex-1">
          <CalendarView leads={[...groups.new, ...groups.in_progress, ...groups.message_sent, ...groups.complete, ...groups.manual_follow_up]} onLeadClick={setSelectedLead} />
        </div>
      )}

      {viewMode === "kanban" ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/90 bg-white/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden">
          <div className="mx-auto max-w-[1600px]">
            <div className={`grid gap-1 rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.05)] ${direction === "inbound" ? "grid-cols-2" : "grid-cols-5"}`}>
              {visibleColumnOrder.map((status: QueueStatus) => {
                const isActive = activeMobileStatus === status;
                const theme = COLUMN_THEMES[status];
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setActiveMobileStatus(status)}
                    className={`flex h-11 w-full flex-col items-center justify-center rounded-xl px-1 text-center transition ${isActive
                      ? "bg-rausch-navy text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                      : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100"}`}
                  >
                    <span className="text-[11px] font-semibold leading-tight">{theme.title}</span>
                    <span className={`mt-0.5 inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${isActive ? "bg-white/20 text-white" : `${theme.countBg} ${theme.countText}`}`}>
                      {groups[status].length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {selectedLead ? (
        <LeadDetailModal
          lead={selectedLead}
          onClose={() => setSelectedLead(null)}
          onSaveNotes={saveLeadNotes}
          isSavingNotes={isSavingNotes}
          onCompleteManualLead={markComplete}
          isSaving={isSaving}
          readOnly={direction === "inbound"}
          notesReadOnly={false}
          hideNotes={viewMode === "calendar"}
        />
      ) : null}

      {toast ? (
        <div
          key={toast.title + toast.sub}
          className="toast-slide-in fixed bottom-20 right-4 z-50 flex w-72 items-start gap-3 overflow-hidden rounded-xl bg-white shadow-[0_8px_32px_rgba(0,0,0,0.14)] ring-1 ring-black/5 md:bottom-6 md:right-6"
        >
          <div className="w-1 shrink-0 self-stretch rounded-l-xl" style={{ backgroundColor: toast.accent }} />
          <div className="flex items-center gap-3 py-3.5 pr-4">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: toast.accent + "1a" }}>
              {toast.icon === "move" && (
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{ color: toast.accent }}>
                  <path d="M8.5 2.5L13 7.5M13 7.5L8.5 12.5M13 7.5H2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
              {toast.icon === "check" && (
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{ color: toast.accent }}>
                  <path d="M2.5 7.5L6 11L12.5 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
              {toast.icon === "save" && (
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{ color: toast.accent }}>
                  <path d="M2 13V3.5L4.5 1H13v12H2zM5 1v4h6V1M4.5 8.5h6M4.5 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 leading-tight">{toast.title}</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-tight">{toast.sub}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
