"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  startOfDay,
  setHours,
  setMinutes,
  setSeconds,
  setMilliseconds,
  eachDayOfInterval,
} from "date-fns";
import type { Lead } from "@/types/lead";

export type CalendarViewMode = "day" | "week" | "month";

interface CalendarViewProps {
  leads: Lead[];
  onLeadClick: (lead: Lead) => void;
}

type CalendarEntry = {
  lead: Lead;
  start: Date;
  end: Date;
  isAllDay: boolean;
  label: string;
  color: string;
};

const VIEW_OPTIONS: CalendarViewMode[] = ["day", "week", "month"];
const START_HOUR = 6;
const END_HOUR = 22;
const SLOT_HEIGHT = 28;
const MINUTES_PER_SLOT = 30;

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  new: { bg: "bg-blue-100", text: "text-blue-900", border: "border-blue-200" },
  in_progress: { bg: "bg-orange-100", text: "text-orange-900", border: "border-orange-200" },
  message_sent: { bg: "bg-sky-100", text: "text-sky-900", border: "border-sky-200" },
  manual_follow_up: { bg: "bg-amber-100", text: "text-amber-900", border: "border-amber-200" },
  complete: { bg: "bg-emerald-100", text: "text-emerald-900", border: "border-emerald-200" },
};

function toDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pickCalendarStart(lead: Lead): Date {
  const raw = lead as Lead & Record<string, unknown>;
  const candidate =
    toDate(raw.scheduled_at) ??
    toDate(raw.scheduled_time) ??
    toDate(raw.appointment_at) ??
    toDate(raw.scheduled_date) ??
    toDate(lead.last_called_at) ??
    toDate(lead.created_at) ??
    new Date();

  return candidate;
}

function getEntry(lead: Lead): CalendarEntry {
  const start = pickCalendarStart(lead);
  const raw = lead as Lead & Record<string, unknown>;
  const hasExplicitSchedule = Boolean(raw.scheduled_at || raw.scheduled_time || raw.appointment_at || raw.scheduled_date || raw.is_all_day || raw.all_day);
  const isAllDay = !hasExplicitSchedule;
  const title = lead.full_name || "Untitled lead";
  const subtitle = lead.appointment_type || lead.service_of_interest || "Lead";
  const color = STATUS_COLORS[lead.queue_status]?.bg ?? "bg-slate-100";

  return {
    lead,
    start,
    end: addMinutes(start, 45),
    isAllDay,
    label: `${title} · ${subtitle}`,
    color,
  };
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60_000);
}

function buildRange(anchor: Date, mode: CalendarViewMode) {
  if (mode === "day") {
    const start = startOfDay(anchor);
    return { start, end: addDays(start, 0) };
  }

  if (mode === "month") {
    return { start: startOfMonth(anchor), end: endOfMonth(anchor) };
  }

  return { start: startOfWeek(anchor, { weekStartsOn: 0 }), end: endOfWeek(anchor, { weekStartsOn: 0 }) };
}

function formatRangeLabel(anchor: Date, mode: CalendarViewMode) {
  if (mode === "month") return format(anchor, "MMMM yyyy");
  if (mode === "day") return format(anchor, "EEE, d MMM yyyy");
  const start = startOfWeek(anchor, { weekStartsOn: 0 });
  const end = endOfWeek(anchor, { weekStartsOn: 0 });
  if (format(start, "MMM yyyy") === format(end, "MMM yyyy")) {
    return `${format(start, "MMM yyyy")}`;
  }
  return `${format(start, "MMM yyyy")} – ${format(end, "MMM yyyy")}`;
}

function getViewNavigation(anchor: Date, mode: CalendarViewMode, delta: number) {
  if (mode === "day") return addDays(anchor, delta);
  if (mode === "month") return addMonths(anchor, delta);
  return addWeeks(anchor, delta);
}

export default function CalendarView({ leads, onLeadClick }: CalendarViewProps) {
  const [mode, setMode] = useState<CalendarViewMode>("week");
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const entries = useMemo(() => leads.map(getEntry), [leads]);
  const { start, end } = useMemo(() => buildRange(anchorDate, mode), [anchorDate, mode]);
  const days = useMemo(() => {
    if (mode === "month") {
      const monthStart = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 0 });
      const monthEnd = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 0 });
      return eachDayOfInterval({ start: monthStart, end: monthEnd });
    }

    return eachDayOfInterval({ start, end: mode === "day" ? start : end });
  }, [anchorDate, end, mode, start]);

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    if (mode === "month") return isSameMonth(entry.start, anchorDate) || isSameMonth(entry.start, start);
    return entry.start >= start && entry.start <= end;
  }), [anchorDate, entries, end, mode, start]);

  const allDayEntries = visibleEntries.filter((entry) => entry.isAllDay);
  const timedEntries = visibleEntries.filter((entry) => !entry.isAllDay);

  const today = new Date();

  const goPrevious = () => setAnchorDate((current) => getViewNavigation(current, mode, -1));
  const goNext = () => setAnchorDate((current) => getViewNavigation(current, mode, 1));

  return (
    <div className="flex min-h-[calc(100vh-80px)] flex-col bg-[#f0f4f8] px-3 py-4 md:px-6 md:py-6">
      <div className="mx-auto w-full max-w-[1600px] rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 md:px-5">
          <div className="flex items-center gap-2">
            <button type="button" onClick={goPrevious} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">‹</button>
            <button type="button" onClick={() => setAnchorDate(new Date())} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Today</button>
            <button type="button" onClick={goNext} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">›</button>
          </div>

          <div className="text-lg font-semibold text-slate-900">{formatRangeLabel(anchorDate, mode)}</div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMode(option)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition ${mode === option ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        {mode === "month" ? (
          <div className="grid grid-cols-7 border-t border-slate-200">
            {[
              "Sun",
              "Mon",
              "Tue",
              "Wed",
              "Thu",
              "Fri",
              "Sat",
            ].map((day) => (
              <div key={day} className="border-b border-r border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 last:border-r-0">{day}</div>
            ))}

            {days.map((day) => {
              const dayEntries = timedEntries.filter((entry) => isSameDay(entry.start, day)).slice(0, 3);
              const overflowCount = timedEntries.filter((entry) => isSameDay(entry.start, day)).length - dayEntries.length;
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => { setAnchorDate(day); setMode("day"); }}
                  className={`min-h-28 border-b border-r border-slate-200 p-2 text-left transition hover:bg-slate-50 last:border-r-0 ${!isSameMonth(day, anchorDate) ? "bg-slate-50/60 text-slate-400" : "bg-white"}`}
                >
                  <div className={`mb-2 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${isToday(day) ? "bg-blue-600 text-white" : "text-slate-700"}`}>
                    {format(day, "d")}
                  </div>
                  <div className="space-y-1">
                    {dayEntries.map((entry) => {
                      const theme = STATUS_COLORS[entry.lead.queue_status] ?? STATUS_COLORS.new;
                      return (
                        <div key={entry.lead.id} className={`rounded-md border px-2 py-1 text-xs font-medium ${theme.bg} ${theme.text} ${theme.border}`} onClick={(event) => { event.stopPropagation(); onLeadClick(entry.lead); }}>
                          <div className="truncate">{entry.lead.full_name}</div>
                          <div className="truncate text-[10px] opacity-80">{entry.lead.appointment_type || entry.lead.service_of_interest || "Lead"}</div>
                        </div>
                      );
                    })}
                    {overflowCount > 0 ? <div className="text-xs text-slate-500">+{overflowCount} more</div> : null}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[980px]">
              <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-t border-slate-200">
                <div className="border-r border-slate-200 bg-slate-50" />
                {days.map((day) => (
                  <div key={day.toISOString()} className={`border-r border-slate-200 px-2 py-3 text-center ${isToday(day) ? "bg-blue-50" : "bg-white"}`}>
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{format(day, "EEE")}</div>
                    <div className={`mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${isToday(day) ? "bg-blue-600 text-white" : "text-slate-800"}`}>
                      {format(day, "d")}
                    </div>
                  </div>
                ))}

                <div className="relative border-r border-slate-200 bg-white">
                  {Array.from({ length: ((END_HOUR - START_HOUR) * 2) + 1 }).map((_, index) => {
                    const minute = index * MINUTES_PER_SLOT;
                    return (
                      <div key={minute} className="flex h-7 items-start justify-end border-b border-slate-100 pr-2 pt-[-2px] text-[11px] text-slate-400">
                        {minute % 60 === 0 ? `${String(START_HOUR + minute / 60).padStart(2, "0")}00` : ""}
                      </div>
                    );
                  })}
                </div>

                {days.map((day) => {
                  const dayEntries = timedEntries.filter((entry) => isSameDay(entry.start, day));
                  const dayStart = setMilliseconds(setSeconds(setMinutes(setHours(day, START_HOUR), 0), 0), 0);
                  const slots = ((END_HOUR - START_HOUR) * 60) / MINUTES_PER_SLOT;
                  const nowLineTop = isSameDay(day, today) ? ((differenceInMinutes(now, dayStart) / MINUTES_PER_SLOT) * SLOT_HEIGHT) : null;
                  return (
                    <div key={day.toISOString()} className={`relative border-r border-slate-200 ${isToday(day) ? "bg-blue-50/30" : "bg-white"}`} style={{ height: slots * SLOT_HEIGHT }}>
                      {Array.from({ length: slots }).map((_, index) => (
                        <div key={index} className="border-b border-slate-100" style={{ height: SLOT_HEIGHT }} />
                      ))}

                      {nowLineTop != null && nowLineTop >= 0 && nowLineTop <= slots * SLOT_HEIGHT ? (
                        <div className="absolute left-0 right-0 z-20" style={{ top: nowLineTop }}>
                          <div className="h-px bg-red-500" />
                          <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-red-500" />
                        </div>
                      ) : null}

                      {dayEntries.map((entry, index) => {
                        const minutesFromStart = Math.max(0, differenceInMinutes(entry.start, dayStart));
                        const top = (minutesFromStart / MINUTES_PER_SLOT) * SLOT_HEIGHT;
                        const height = Math.max(SLOT_HEIGHT, (differenceInMinutes(entry.end, entry.start) / MINUTES_PER_SLOT) * SLOT_HEIGHT);
                        const theme = STATUS_COLORS[entry.lead.queue_status] ?? STATUS_COLORS.new;
                        return (
                          <button
                            key={entry.lead.id + index}
                            type="button"
                            onClick={() => onLeadClick(entry.lead)}
                            className={`absolute left-1 right-1 z-10 rounded-md border px-2 py-1 text-left text-[11px] shadow-sm transition hover:brightness-95 ${theme.bg} ${theme.text} ${theme.border}`}
                            style={{ top, height }}
                          >
                            <div className="truncate font-semibold">{entry.lead.full_name}</div>
                            <div className="truncate opacity-80">{entry.lead.appointment_type || entry.lead.service_of_interest || "Lead"}</div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-200 px-4 py-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400">All day</div>
                {allDayEntries.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {allDayEntries.map((entry) => {
                      const theme = STATUS_COLORS[entry.lead.queue_status] ?? STATUS_COLORS.new;
                      return (
                        <button
                          key={entry.lead.id}
                          type="button"
                          onClick={() => onLeadClick(entry.lead)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium ${theme.bg} ${theme.text} ${theme.border}`}
                        >
                          {entry.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No all-day appointments.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}