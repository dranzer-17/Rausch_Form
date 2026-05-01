"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Building2, Mail, MapPin, Megaphone, Phone, RefreshCw, X } from "lucide-react";
import NoteForm from "@/components/crm/NoteForm";
import { Lead, QueueStatus } from "@/types/lead";

interface LeadDetailModalProps {
  lead: Lead;
  onClose: () => void;
  onSaveNotes: (notes: string) => Promise<void>;
  isSavingNotes: boolean;
  onCompleteManualLead: (notes: string) => Promise<void>;
  isSaving: boolean;
  readOnly?: boolean;
  notesReadOnly?: boolean;
  onSaveScheduled?: (iso: string | null) => Promise<void>;
  hideNotes?: boolean;
}

const statusLabel: Record<QueueStatus, string> = {
  new: "New Leads",
  in_progress: "In Progress",
  message_sent: "SMS Sent",
  complete: "Complete",
  manual_follow_up: "Manual Follow-Up",
};

const statusStyle: Record<QueueStatus, string> = {
  new: "bg-blue-100 text-rausch-navy",
  in_progress: "bg-orange-100 text-orange-800",
  message_sent: "bg-sky-100 text-sky-800",
  complete: "bg-emerald-100 text-emerald-800",
  manual_follow_up: "bg-amber-100 text-amber-800",
};

export default function LeadDetailModal({
  lead,
  onClose,
  onSaveNotes,
  isSavingNotes,
  onCompleteManualLead,
  isSaving,
  readOnly = false,
  notesReadOnly,
  onSaveScheduled,
  hideNotes = false,
}: LeadDetailModalProps) {
  const isNotesReadOnly = notesReadOnly ?? readOnly;
  const [scheduledValue, setScheduledValue] = useState<string | null>(
    lead.scheduled_at ? new Date(lead.scheduled_at).toISOString().slice(0, 16) : null,
  );

  async function handleSaveScheduled() {
    if (!onSaveScheduled) return;
    const iso = scheduledValue ? new Date(scheduledValue).toISOString() : null;
    await onSaveScheduled(iso);
  }
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-rausch-navy/40 p-4 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="border-b border-zinc-100 pb-4">
          <h2 className="text-2xl font-bold tracking-tight text-rausch-navy">{lead.full_name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[lead.queue_status]}`}>
              {statusLabel[lead.queue_status]}
            </span>
            <span className="text-xs text-zinc-400">
              Added {format(new Date(lead.created_at), "dd MMM yyyy, h:mm a")}
            </span>
          </div>
        </div>

        {/* Contact info */}
        <section className="mt-4 rounded-xl bg-slate-50 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Contact</h3>
          <div className="mt-2 space-y-2 text-sm text-zinc-700">
            <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-rausch-navy/60" />{lead.email || "No email"}</p>
            <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-rausch-navy/60" />{lead.phone || "No phone"}</p>
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-rausch-navy/60" />{lead.preferred_location || "No preferred location"}</p>
          </div>
        </section>

        {/* Appointment info */}
        <section className="mt-4 rounded-xl bg-slate-50 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Appointment</h3>
          <div className="mt-2 grid gap-2 text-sm text-zinc-700 sm:grid-cols-2">
            <p className="flex items-center gap-2"><Building2 className="h-4 w-4 text-rausch-navy/60" />{lead.appointment_type || lead.service_of_interest || "General Inquiry"}</p>
            <p className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-rausch-navy/60" />{lead.source || lead.source_campaign || "No source"}</p>
            <p className="flex items-center gap-2"><RefreshCw className="h-4 w-4 text-rausch-navy/60" />{lead.call_attempts} call attempt{lead.call_attempts !== 1 ? "s" : ""}</p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-rausch-navy/60" />
              {lead.call_status || (lead.call_attempts > 0 ? "Called" : "Not called yet")}
            </p>
          </div>
          <div className="mt-3 grid gap-2">
            <label className="text-xs font-medium text-zinc-500">Schedule</label>
            <div className="flex items-center gap-2">
              <input
                type="datetime-local"
                value={scheduledValue ?? ""}
                onChange={(e) => setScheduledValue(e.target.value || null)}
                className="rounded-md border border-slate-300 px-2 py-1 text-sm"
              />
              <button
                type="button"
                onClick={handleSaveScheduled}
                className="rounded-md bg-blue-700 px-3 py-1 text-sm font-medium text-white hover:bg-blue-800"
              >
                Save Time
              </button>
            </div>
          </div>
        </section>

        {/* Notes */}
        {!hideNotes ? (
          <section className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Notes</h3>
            <div className="mt-3">
              {isNotesReadOnly ? (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600">
                  {lead.notes || "No notes available."}
                </div>
              ) : (
                <NoteForm
                  initialNotes={lead.notes}
                  onSubmit={onSaveNotes}
                  isSaving={isSavingNotes}
                  submitLabel="Save Notes"
                  placeholder="Add or update notes for this lead..."
                />
              )}
            </div>
          </section>
        ) : null}

        {/* Manual follow-up action */}
        {lead.queue_status === "manual_follow_up" && !readOnly ? (
          <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-semibold text-amber-900">Complete this Follow-Up</h3>
            <p className="mt-1 text-xs text-amber-700">Add any notes, then mark the lead as complete.</p>
            <div className="mt-3">
              <NoteForm initialNotes={lead.notes} onSubmit={onCompleteManualLead} isSaving={isSaving} />
            </div>
          </section>
        ) : null}

        {readOnly ? (
          <p className="mt-4 text-xs text-zinc-500">Inbound call — drag to move between columns or add notes below.</p>
        ) : null}
      </div>
    </div>
  );
}
