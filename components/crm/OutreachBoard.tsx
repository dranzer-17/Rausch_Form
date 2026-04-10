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
import { useEffect, useRef, useState } from "react";
import CrmTopBar from "@/components/crm/CrmTopBar";
import KanbanColumn from "@/components/crm/KanbanColumn";
import {
  DND_COLUMN_PREFIX,
  DND_LEAD_PREFIX,
  fromLeadDndId,
  findLeadStatus,
} from "@/components/crm/dnd-utils";
import OutreachDetailModal from "@/components/crm/OutreachDetailModal";
import OutreachDismissedColumn, { DISMISSED_COLUMN_ID } from "@/components/crm/OutreachDismissedColumn";
import { COLUMN_THEMES } from "@/components/crm/column-themes";
import { LeadCardOverlay } from "@/components/crm/LeadCard";
import { CallDirection, Lead, LeadGroups, LeadStats, QueueStatus } from "@/types/lead";
import { OutreachGroups, OutreachQueueStatus, OutreachRecord } from "@/types/outreach";
import { format } from "date-fns";

interface OutreachBoardProps {
  direction: CallDirection;
  onDirectionChange: (d: CallDirection) => void;
}

const OUTREACH_COLUMNS: OutreachQueueStatus[] = ["new", "in_progress", "complete"];

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  callback_scheduled: "Callback Scheduled",
  booking_link_sent: "Booking Link Sent",
  transferred_human: "Transferred to Human",
};

function formatStatus(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

/** Map an OutreachRecord to a Lead shape so we can reuse KanbanColumn + LeadCard */
function toDisplayLead(record: OutreachRecord): Lead {
  return {
    id: record.id,
    full_name: record.name,
    email: record.email_address,
    phone: record.phone_number,
    service_of_interest: formatStatus(record.status),
    preferred_location: null,
    source_campaign: record.appointment_date
      ? (() => { try { return `Appt: ${format(new Date(record.appointment_date!), "MMM d, yyyy")}`; } catch { return record.appointment_date; } })()
      : null,
    queue_status: record.queue_status as QueueStatus,
    call_attempts: record.call_attempts,
    last_called_at: null,
    notes: null,
    created_at: record.created_at && !isNaN(new Date(record.created_at).getTime()) ? record.created_at : new Date().toISOString(),
    updated_at: record.created_at && !isNaN(new Date(record.created_at).getTime()) ? record.created_at : new Date().toISOString(),
  };
}

function toLeadGroups(og: OutreachGroups): LeadGroups {
  return {
    new: og.new.map(toDisplayLead),
    in_progress: og.in_progress.map(toDisplayLead),
    complete: og.complete.map(toDisplayLead),
    manual_follow_up: [],
  };
}

function deriveStats(og: OutreachGroups): LeadStats {
  const all = [...og.new, ...og.in_progress, ...og.complete, ...og.dismissed];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return {
    total: all.length,
    new: og.new.length,
    in_progress: og.in_progress.length,
    complete: og.complete.length,
    manual_follow_up: 0,
    today: all.filter((r) => new Date(r.created_at) >= todayStart).length,
  };
}

const EMPTY: OutreachGroups = { new: [], in_progress: [], complete: [], dismissed: [] };

async function updateOutreachStatus(id: string, status: OutreachQueueStatus, rawStatus?: string): Promise<OutreachRecord> {
  const res = await fetch(`/api/outreach/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ queue_status: status, raw_status: rawStatus }),
  });
  if (!res.ok) throw new Error("Status update failed");
  return (await res.json()) as OutreachRecord;
}

function getTargetStatus(event: DragEndEvent): OutreachQueueStatus | null {
  const overData = event.over?.data.current as { status?: string } | undefined;
  if (overData?.status) return overData.status as OutreachQueueStatus;
  const overId = String(event.over?.id ?? "");
  if (overId === DISMISSED_COLUMN_ID) return "dismissed";
  if (overId.startsWith(DND_COLUMN_PREFIX)) {
    return overId.slice(DND_COLUMN_PREFIX.length) as OutreachQueueStatus;
  }
  return null;
}

function findRecordById(groups: OutreachGroups, id: string): OutreachRecord | null {
  for (const col of OUTREACH_COLUMNS) {
    const found = groups[col].find((r) => r.id === id);
    if (found) return found;
  }
  return null;
}

function findRecordStatus(groups: OutreachGroups, id: string): OutreachQueueStatus | null {
  for (const col of OUTREACH_COLUMNS) {
    if (groups[col].some((r) => r.id === id)) return col;
  }
  return null;
}

function resolveStatusFromDndId(
  groups: OutreachGroups,
  leadGroups: LeadGroups,
  dndId: string,
): OutreachQueueStatus | null {
  if (dndId === DISMISSED_COLUMN_ID) return "dismissed";
  if (dndId.startsWith(DND_COLUMN_PREFIX)) {
    return dndId.slice(DND_COLUMN_PREFIX.length) as OutreachQueueStatus;
  }
  if (dndId.startsWith(DND_LEAD_PREFIX)) {
    const leadId = fromLeadDndId(dndId);
    return findLeadStatus(leadGroups, leadId) as OutreachQueueStatus | null;
  }
  return null;
}

function mergeUpdated(
  groups: OutreachGroups,
  updated: OutreachRecord,
  status: OutreachQueueStatus,
): OutreachGroups {
  let found = false;
  const next = { ...groups };
  for (const col of OUTREACH_COLUMNS) {
    next[col] = groups[col].map((r) => {
      if (r.id !== updated.id) return r;
      found = true;
      return { ...r, ...updated, queue_status: status };
    });
  }
  if (!found) {
    next[status] = [{ ...updated, queue_status: status }, ...next[status]];
  }
  return next;
}

export default function OutreachBoard({ direction, onDirectionChange }: OutreachBoardProps) {
  const [groups, setGroups] = useState<OutreachGroups>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<OutreachRecord | null>(null);
  const [pendingComplete, setPendingComplete] = useState<{ id: string; snapshotGroups: OutreachGroups } | null>(null);
  const [pendingDismiss, setPendingDismiss] = useState<{ id: string; snapshotGroups: OutreachGroups } | null>(null);
  const [activeMobileStatus, setActiveMobileStatus] = useState<OutreachQueueStatus>("new");
  const pendingMovesRef = useRef<Map<string, OutreachQueueStatus>>(new Map());
  const dragStartGroupsRef = useRef<OutreachGroups | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const leadGroups = toLeadGroups(groups);
  const stats = deriveStats(groups);

  const refreshData = async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const res = await fetch(`/api/outreach?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Fetch failed");
      const incoming = (await res.json()) as OutreachGroups;
      setGroups(incoming);
      setError(null);
    } catch {
      setError("Unable to load outreach data. Please retry.");
    } finally {
      if (manual) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void refreshData(false);
  }, []);

  useEffect(() => {
    const id = setInterval(() => void refreshData(false), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const handleCardClick = (lead: Lead) => {
    const record = findRecordById(groups, lead.id);
    if (record) setSelectedRecord(record);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const activeId = String(event.active.id);
    if (!activeId.startsWith(DND_LEAD_PREFIX)) return;
    setActiveLeadId(fromLeadDndId(activeId));
    dragStartGroupsRef.current = groups;
  };

  const handleDragCancel = (_event: DragCancelEvent) => {
    if (dragStartGroupsRef.current) setGroups(dragStartGroupsRef.current);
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
      const currentLeadGroups = toLeadGroups(current);
      const sourceStatus = findRecordStatus(current, draggedLeadId);
      const targetStatus = resolveStatusFromDndId(current, currentLeadGroups, overId);
      if (!sourceStatus || !targetStatus || !OUTREACH_COLUMNS.includes(targetStatus)) return current;

      const sourceItems = current[sourceStatus];
      const sourceIndex = sourceItems.findIndex((r) => r.id === draggedLeadId);
      if (sourceIndex < 0) return current;

      if (sourceStatus === targetStatus) {
        if (!overId.startsWith(DND_LEAD_PREFIX)) return current;
        const overLeadId = fromLeadDndId(overId);
        const overIndex = sourceItems.findIndex((r) => r.id === overLeadId);
        if (overIndex < 0 || overLeadId === draggedLeadId || sourceIndex === overIndex) return current;
        return { ...current, [sourceStatus]: arrayMove(sourceItems, sourceIndex, overIndex) };
      }

      const draggedRecord = sourceItems[sourceIndex];
      const sourceNext = sourceItems.filter((r) => r.id !== draggedLeadId);
      const targetItems = current[targetStatus];
      const overLeadId = overId.startsWith(DND_LEAD_PREFIX) ? fromLeadDndId(overId) : null;

      let insertIndex = targetItems.length;
      if (overLeadId) {
        const overIndex = targetItems.findIndex((r) => r.id === overLeadId);
        if (overIndex >= 0) {
          const isBelowOverItem =
            event.active.rect.current.translated != null &&
            event.active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
          insertIndex = overIndex + (isBelowOverItem ? 1 : 0);
        }
      }

      const targetNext = [...targetItems];
      targetNext.splice(insertIndex, 0, { ...draggedRecord, queue_status: targetStatus });

      return { ...current, [sourceStatus]: sourceNext, [targetStatus]: targetNext };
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
    if (!event.over) { setGroups(initialGroups); return; }

    const sourceStatus = findRecordStatus(initialGroups, leadId);
    const currentLeadGroups = toLeadGroups(groups);
    const targetStatus =
      resolveStatusFromDndId(groups, currentLeadGroups, String(event.over.id)) ?? fallbackTarget;

    if (!sourceStatus || !targetStatus || !OUTREACH_COLUMNS.includes(targetStatus as OutreachQueueStatus)) {
      setGroups(initialGroups);
      return;
    }

    if (sourceStatus === targetStatus) return;

    // If dropping into complete, ask user which status to use
    if (targetStatus === "complete") {
      setPendingComplete({ id: leadId, snapshotGroups: initialGroups });
      return;
    }

    // If dropping into dismissed, ask user which dismissed status to use
    if (targetStatus === "dismissed") {
      setPendingDismiss({ id: leadId, snapshotGroups: initialGroups });
      return;
    }

    pendingMovesRef.current.set(leadId, targetStatus as OutreachQueueStatus);
    setError(null);

    try {
      const updated = await updateOutreachStatus(leadId, targetStatus as OutreachQueueStatus);
      pendingMovesRef.current.delete(leadId);
      setGroups((current) => mergeUpdated(current, updated, targetStatus as OutreachQueueStatus));
      setToast(`Moved to ${targetStatus === "new" ? "New" : "In Progress"}.`);
    } catch {
      pendingMovesRef.current.delete(leadId);
      setGroups(initialGroups);
      setError("Status update failed. Move was rolled back.");
    }
  };

  const confirmComplete = async (rawStatus: "booking_link_sent" | "transferred_human") => {
    if (!pendingComplete) return;
    const { id, snapshotGroups } = pendingComplete;
    setPendingComplete(null);
    pendingMovesRef.current.set(id, "complete");
    setError(null);
    try {
      const updated = await updateOutreachStatus(id, "complete", rawStatus);
      pendingMovesRef.current.delete(id);
      setGroups((current) => mergeUpdated(current, updated, "complete"));
      setToast("Moved to Complete.");
    } catch {
      pendingMovesRef.current.delete(id);
      setGroups(snapshotGroups);
      setError("Status update failed. Move was rolled back.");
    }
  };

  const cancelComplete = () => {
    if (!pendingComplete) return;
    setGroups(pendingComplete.snapshotGroups);
    setPendingComplete(null);
  };

  const confirmDismiss = async (rawStatus: "declined" | "no_answer") => {
    if (!pendingDismiss) return;
    const { id, snapshotGroups } = pendingDismiss;
    setPendingDismiss(null);
    pendingMovesRef.current.set(id, "dismissed");
    setError(null);
    try {
      const updated = await updateOutreachStatus(id, "dismissed", rawStatus);
      pendingMovesRef.current.delete(id);
      setGroups((current) => mergeUpdated(current, updated, "dismissed"));
      setToast("Moved to Dismissed.");
    } catch {
      pendingMovesRef.current.delete(id);
      setGroups(snapshotGroups);
      setError("Status update failed. Move was rolled back.");
    }
  };

  const cancelDismiss = () => {
    if (!pendingDismiss) return;
    setGroups(pendingDismiss.snapshotGroups);
    setPendingDismiss(null);
  };

  const activeRecordStatus = activeLeadId ? findRecordStatus(groups, activeLeadId) : null;
  const activeDraggableStatus = activeRecordStatus === "dismissed" ? null : activeRecordStatus;
  const activeLead = activeLeadId && activeDraggableStatus
    ? leadGroups[activeDraggableStatus]?.find((l) => l.id === activeLeadId) ?? null
    : null;
  const activeLeadStatus = activeDraggableStatus as QueueStatus | null;

  return (
    <div className="flex min-h-screen flex-col bg-[#f0f4f8]">
      <CrmTopBar
        stats={stats}
        isRefreshing={isRefreshing}
        onRefresh={() => void refreshData(true)}
        direction={direction}
        onDirectionChange={onDirectionChange}
      />

      {error ? (
        <div className="mx-4 mt-4 rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm text-zinc-800 md:mx-6">
          <div className="flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void refreshData(true)}
              className="rounded-full bg-rausch-orange px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-500"
            >
              Retry
            </button>
          </div>
        </div>
      ) : null}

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
            {/* Mobile: single active column */}
            <div className="md:hidden">
              {activeMobileStatus === "dismissed" ? (
                <OutreachDismissedColumn
                  records={groups.dismissed}
                  onCardClick={setSelectedRecord}
                />
              ) : (
                <KanbanColumn
                  theme={COLUMN_THEMES[activeMobileStatus as QueueStatus]}
                  status={activeMobileStatus as QueueStatus}
                  leads={leadGroups[activeMobileStatus as QueueStatus]}
                  onCardClick={handleCardClick}
                />
              )}
            </div>

            {/* Desktop: 4 columns */}
            <div className="hidden md:grid md:grid-cols-4 md:gap-5">
              {OUTREACH_COLUMNS.map((col) => (
                <KanbanColumn
                  key={col}
                  theme={COLUMN_THEMES[col as QueueStatus]}
                  status={col as QueueStatus}
                  leads={leadGroups[col as QueueStatus]}
                  onCardClick={handleCardClick}
                />
              ))}
              <OutreachDismissedColumn
                records={groups.dismissed}
                onCardClick={setSelectedRecord}
              />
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

      {/* Mobile bottom tabs */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/90 bg-white/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden">
        <div className="mx-auto max-w-[1600px]">
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
            {OUTREACH_COLUMNS.map((col) => {
              const isActive = activeMobileStatus === col;
              const theme = COLUMN_THEMES[col as QueueStatus];
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => setActiveMobileStatus(col)}
                  className={`flex h-11 w-full flex-col items-center justify-center rounded-xl px-1 text-center transition ${
                    isActive
                      ? "bg-rausch-navy text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                      : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <span className="text-[11px] font-semibold leading-tight">{theme.title}</span>
                  <span className={`mt-0.5 inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${isActive ? "bg-white/20 text-white" : `${theme.countBg} ${theme.countText}`}`}>
                    {groups[col].length}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveMobileStatus("dismissed")}
              className={`flex h-11 w-full flex-col items-center justify-center rounded-xl px-1 text-center transition ${
                activeMobileStatus === "dismissed"
                  ? "bg-rausch-navy text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                  : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span className="text-[11px] font-semibold leading-tight">Dismissed</span>
              <span className={`mt-0.5 inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${activeMobileStatus === "dismissed" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"}`}>
                {groups.dismissed.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {selectedRecord ? (
        <OutreachDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
        />
      ) : null}

      {pendingDismiss ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-rausch-navy/40 p-4 backdrop-blur-sm"
          onClick={cancelDismiss}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900">Dismiss Lead</h2>
            <p className="mt-1 text-sm text-slate-500">Why is this lead being dismissed?</p>
            <div className="mt-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => void confirmDismiss("declined")}
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm font-medium text-rose-800 transition hover:bg-rose-100"
              >
                Declined
              </button>
              <button
                type="button"
                onClick={() => void confirmDismiss("no_answer")}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                No Answer
              </button>
            </div>
            <button
              type="button"
              onClick={cancelDismiss}
              className="mt-4 w-full rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-500 transition hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-20 right-4 z-50 rounded-xl bg-rausch-navy px-4 py-2.5 text-sm font-medium text-white shadow-lg md:bottom-4">
          {toast}
        </div>
      ) : null}

      {pendingComplete ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-rausch-navy/40 p-4 backdrop-blur-sm"
          onClick={cancelComplete}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900">Mark as Complete</h2>
            <p className="mt-1 text-sm text-slate-500">How was this lead completed?</p>
            <div className="mt-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => void confirmComplete("booking_link_sent")}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left text-sm font-medium text-emerald-800 transition hover:bg-emerald-100"
              >
                Booking Link Sent
              </button>
              <button
                type="button"
                onClick={() => void confirmComplete("transferred_human")}
                className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-left text-sm font-medium text-violet-800 transition hover:bg-violet-100"
              >
                Transferred to Human
              </button>
            </div>
            <button
              type="button"
              onClick={cancelComplete}
              className="mt-4 w-full rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-500 transition hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
