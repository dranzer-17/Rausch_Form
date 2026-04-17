import { Lead, LeadGroups, QueueStatus } from "@/types/lead";

export const DND_COLUMN_PREFIX = "column-";
export const DND_LEAD_PREFIX = "lead-";

export function toLeadDndId(leadId: string): string {
  return `${DND_LEAD_PREFIX}${leadId}`;
}

export function toColumnDndId(status: QueueStatus): string {
  return `${DND_COLUMN_PREFIX}${status}`;
}

export function fromLeadDndId(id: string): string {
  return id.startsWith(DND_LEAD_PREFIX) ? id.slice(DND_LEAD_PREFIX.length) : id;
}

function cloneGroups(groups: LeadGroups): LeadGroups {
  return {
    new: [...groups.new],
    in_progress: [...groups.in_progress],
    message_sent: [...(groups.message_sent ?? [])],
    manual_follow_up: [...groups.manual_follow_up],
    complete: [...groups.complete],
  };
}

export function findLeadStatus(groups: LeadGroups, leadId: string): QueueStatus | null {
  if (groups.new.some((lead) => lead.id === leadId)) return "new";
  if (groups.in_progress.some((lead) => lead.id === leadId)) return "in_progress";
  if ((groups.message_sent ?? []).some((lead) => lead.id === leadId)) return "message_sent";
  if (groups.manual_follow_up.some((lead) => lead.id === leadId)) return "manual_follow_up";
  if (groups.complete.some((lead) => lead.id === leadId)) return "complete";
  return null;
}

function findLead(groups: LeadGroups, leadId: string): Lead | null {
  for (const status of ["new", "in_progress", "message_sent", "manual_follow_up", "complete"] as QueueStatus[]) {
    const found = (groups[status] ?? []).find((lead) => lead.id === leadId);
    if (found) return found;
  }
  return null;
}

function removeLeadEverywhere(groups: LeadGroups, leadId: string): LeadGroups {
  return {
    new: groups.new.filter((lead) => lead.id !== leadId),
    in_progress: groups.in_progress.filter((lead) => lead.id !== leadId),
    message_sent: (groups.message_sent ?? []).filter((lead) => lead.id !== leadId),
    manual_follow_up: groups.manual_follow_up.filter((lead) => lead.id !== leadId),
    complete: groups.complete.filter((lead) => lead.id !== leadId),
  };
}

export function upsertLeadIntoStatus(groups: LeadGroups, lead: Lead, status: QueueStatus): LeadGroups {
  const cleaned = removeLeadEverywhere(groups, lead.id);
  return {
    ...cleaned,
    [status]: [{ ...lead, queue_status: status }, ...cleaned[status]],
  };
}

export function moveLeadToStatus(
  groups: LeadGroups,
  leadId: string,
  targetStatus: QueueStatus,
): { nextGroups: LeadGroups; movedLead: Lead; sourceStatus: QueueStatus } | null {
  const sourceStatus = findLeadStatus(groups, leadId);
  if (!sourceStatus || sourceStatus === targetStatus) return null;

  const lead = findLead(groups, leadId);
  if (!lead) return null;

  const movedLead: Lead = {
    ...lead,
    queue_status: targetStatus,
    updated_at: new Date().toISOString(),
  };

  return {
    sourceStatus,
    movedLead,
    nextGroups: upsertLeadIntoStatus(cloneGroups(groups), movedLead, targetStatus),
  };
}

export function reconcileWithPendingMoves(
  currentGroups: LeadGroups,
  incomingGroups: LeadGroups,
  pendingMoves: Map<string, QueueStatus>,
): LeadGroups {
  let next = cloneGroups(incomingGroups);

  for (const [leadId, pendingStatus] of pendingMoves.entries()) {
    const localLead = findLead(currentGroups, leadId);
    if (!localLead) {
      pendingMoves.delete(leadId);
      continue;
    }
    next = upsertLeadIntoStatus(next, { ...localLead, queue_status: pendingStatus }, pendingStatus);
  }

  return next;
}