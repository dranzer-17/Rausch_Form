"use client";

import { format } from "date-fns";

function formatPT(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(dateStr)) + " PT";
  } catch {
    return dateStr;
  }
}
import { CalendarDays, Clock, Mail, Phone, RefreshCw, X } from "lucide-react";
import type { OutreachRecord, OutreachQueueStatus } from "@/types/outreach";

interface OutreachDetailModalProps {
  record: OutreachRecord;
  onClose: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  called_waiting: "Called – Waiting",
  callback_scheduled: "Callback Scheduled",
  booking_link_sent: "Booking Link Sent",
  transferred_human: "Transferred to Human",
};

const QUEUE_STYLE: Record<OutreachQueueStatus, string> = {
  new: "bg-blue-100 text-blue-800",
  in_progress: "bg-orange-100 text-orange-800",
  complete: "bg-emerald-100 text-emerald-800",
  dismissed: "bg-rose-100 text-rose-800",
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  called_waiting: "bg-yellow-50 text-yellow-700 border border-yellow-200",
  callback_scheduled: "bg-orange-50 text-orange-700 border border-orange-200",
  booking_link_sent: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  transferred_human: "bg-violet-50 text-violet-700 border border-violet-200",
};

export default function OutreachDetailModal({ record, onClose }: OutreachDetailModalProps) {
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
          <h2 className="text-2xl font-bold tracking-tight text-rausch-navy">{record.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${QUEUE_STYLE[record.queue_status]}`}>
              {record.queue_status === "new" ? "New" : record.queue_status === "in_progress" ? "In Progress" : "Complete"}
            </span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[record.status] ?? "bg-slate-100 text-slate-700"}`}>
              {STATUS_LABELS[record.status] ?? record.status}
            </span>
            <span className="text-xs text-zinc-400">
              Added {!isNaN(new Date(record.created_at).getTime()) ? format(new Date(record.created_at), "dd MMM yyyy, h:mm a") : "—"}
            </span>
          </div>
        </div>

        {/* Contact info */}
        <section className="mt-4 rounded-xl bg-slate-50 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Contact</h3>
          <div className="mt-2 space-y-2 text-sm text-zinc-700">
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-rausch-navy/60" />
              {record.email_address || "No email"}
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-rausch-navy/60" />
              {record.phone_number || "No phone"}
            </p>
          </div>
        </section>

        {/* Scheduling info */}
        <section className="mt-4 rounded-xl bg-slate-50 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Scheduling</h3>
          <div className="mt-2 grid gap-2 text-sm text-zinc-700 sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-rausch-navy/60" />
              {record.appointment_date && !isNaN(new Date(record.appointment_date).getTime())
                ? format(new Date(record.appointment_date), "dd MMM yyyy")
                : record.appointment_date || "No appointment date"}
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-rausch-navy/60" />
              {record.scheduled_call_at && !isNaN(new Date(record.scheduled_call_at).getTime())
                ? formatPT(record.scheduled_call_at)
                : record.scheduled_call_at || "No scheduled call"}
            </p>
            <p className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-rausch-navy/60" />
              {record.call_attempts} call attempt{record.call_attempts !== 1 ? "s" : ""}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
