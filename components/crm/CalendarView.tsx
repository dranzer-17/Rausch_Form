"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import type { Lead, QueueStatus } from "@/types/lead";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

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
  hasSchedule: boolean;
  label: string;
  theme: { bg: string; text: string; border: string };
};

const VIEW_OPTIONS: CalendarViewMode[] = ["day", "week", "month"];
const START_HOUR = 6;
const END_HOUR = 19;
const SLOT_HEIGHT = 24;
const MINUTES_PER_SLOT = 30;

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  new: { bg: "bg-blue-100", text: "text-blue-900", border: "border-blue-200" },
  in_progress: { bg: "bg-orange-100", text: "text-orange-900", border: "border-orange-200" },
  message_sent: { bg: "bg-sky-100", text: "text-sky-900", border: "border-sky-200" },
  manual_follow_up: { bg: "bg-amber-100", text: "text-amber-900", border: "border-amber-200" },
  complete: { bg: "bg-emerald-100", text: "text-emerald-900", border: "border-emerald-200" },
};

const LOCATION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  "Laguna Niguel": { bg: "bg-indigo-100", text: "text-indigo-900", border: "border-indigo-200" },
  "Dana Point": { bg: "bg-teal-100", text: "text-teal-900", border: "border-teal-200" },
  "Mission Viejo": { bg: "bg-fuchsia-100", text: "text-fuchsia-900", border: "border-fuchsia-200" },
  "Fort Fitness - Laguna Hills": { bg: "bg-rose-100", text: "text-rose-900", border: "border-rose-200" },
};

function locationTheme(lead: Lead): { bg: string; text: string; border: string } {
  const loc = lead.preferred_location?.trim();
  if (loc && LOCATION_COLORS[loc]) return LOCATION_COLORS[loc];
  return STATUS_COLORS[lead.queue_status] ?? { bg: "bg-slate-100", text: "text-slate-900", border: "border-slate-200" };
}

function toDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateKey(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

function buildLocalDateTime(dateStr: string, timeStr: string | null): Date | null {
  const d = String(dateStr ?? "").trim();
  if (!d) return null;
  const t = String(timeStr ?? "").trim();
  const iso = t ? `${d}T${t}` : `${d}T00:00:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pickCalendarStart(lead: Lead, appointmentOverride: { appointment_date: string; appointment_time: string | null } | null): Date {
  const raw = lead as Lead & Record<string, unknown>;
  const scheduled = toDate(raw.scheduled_at);
  if (scheduled) return scheduled;

  if (appointmentOverride) {
    if (appointmentOverride.appointment_time) {
      const fromAppointment = buildLocalDateTime(appointmentOverride.appointment_date, appointmentOverride.appointment_time);
      if (fromAppointment) return fromAppointment;
    }
    const fromAppointmentDate = buildLocalDateTime(appointmentOverride.appointment_date, null);
    if (fromAppointmentDate) return fromAppointmentDate;
  }
  const candidate =
    toDate(raw.scheduled_time) ??
    toDate(raw.appointment_at) ??
    toDate(raw.scheduled_date) ??
    toDate(lead.last_called_at) ??
    toDate(lead.created_at) ??
    new Date();

  return candidate;
}

function getEntry(lead: Lead, appointmentOverride: { appointment_date: string; appointment_time: string | null } | null): CalendarEntry {
  const start = pickCalendarStart(lead, appointmentOverride);
  const raw = lead as Lead & Record<string, unknown>;
  const hasScheduledAt = Boolean(toDate(raw.scheduled_at));
  const hasAppointmentTime = Boolean(appointmentOverride?.appointment_time) || hasScheduledAt;
  const hasAppointmentDate = Boolean(appointmentOverride?.appointment_date);
  const hasExplicitSchedule = Boolean(
    hasAppointmentDate ||
      raw.scheduled_at ||
      raw.scheduled_time ||
      raw.appointment_at ||
      raw.scheduled_date ||
      raw.is_all_day ||
      raw.all_day,
  );
  const isAllDay = hasExplicitSchedule ? !hasAppointmentTime && !hasScheduledAt && !raw.scheduled_time && !raw.appointment_at : true;
  const title = lead.full_name || "Untitled lead";
  const subtitle = lead.appointment_type || lead.service_of_interest || "Lead";
  const theme = locationTheme(lead);

  return {
    lead,
    start,
    end: addMinutes(start, 30),
    isAllDay,
    hasSchedule: hasExplicitSchedule,
    label: `${title} · ${subtitle}`,
    theme,
  };
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60_000);
}

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"] as const;
const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Lowercase am/pm, no space — e.g. 10:30pm (Google Calendar–style). */
function formatCompactTime(d: Date): string {
  return `${format(d, "h:mm")}${format(d, "a").toLowerCase()}`;
}

function formatEventTimeRange(start: Date, end: Date): string {
  return `${formatCompactTime(start)} – ${formatCompactTime(end)}`;
}

function leadEventTitle(lead: Lead): string {
  const t = lead.appointment_type?.trim() || lead.service_of_interest?.trim();
  return t || "Lead";
}

function leadLocationLine(lead: Lead): string {
  const loc = lead.preferred_location?.trim();
  return loc || "No location";
}

function stripNotesForCalendar(lead: Lead): Lead {
  return { ...lead, notes: null };
}

const QUEUE_ARIA: Record<QueueStatus, string> = {
  new: "Needs contact",
  in_progress: "In progress",
  message_sent: "Message sent",
  complete: "Complete",
  manual_follow_up: "Manual follow-up",
};

function leadQueueAria(lead: Lead): string {
  return QUEUE_ARIA[lead.queue_status] ?? "Lead";
}

function buildTimedEventAriaLabel(entry: CalendarEntry): string {
  const { lead, start, end } = entry;
  const rangeVerbal = `${formatCompactTime(start)} to ${formatCompactTime(end)}`;
  return [
    rangeVerbal,
    leadEventTitle(lead),
    lead.full_name,
    leadQueueAria(lead),
    leadLocationLine(lead),
    format(start, "d MMM yyyy"),
  ].join(", ");
}

function formatHourGutterLabel(hour24: number): string {
  const d = new Date(2020, 0, 1, hour24, 0);
  return format(d, "h a");
}

function formatHalfHourGutterLabel(hour24: number): string {
  const d = new Date(2020, 0, 1, hour24, 30);
  return format(d, "h:mm");
}

function buildRange(anchor: Date, mode: CalendarViewMode) {
  if (mode === "day") {
    const start = startOfDay(anchor);
    return { start, end: addDays(start, 1) };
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
  if (format(start, "yyyy") !== format(end, "yyyy")) {
    return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
  }
  if (format(start, "MMM") !== format(end, "MMM")) {
    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  }
  return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
}

function getViewNavigation(anchor: Date, mode: CalendarViewMode, delta: number) {
  if (mode === "day") return addDays(anchor, delta);
  if (mode === "month") return addMonths(anchor, delta);
  return addWeeks(anchor, delta);
}

const LOCATION_DOT: Record<string, string> = {
  "Laguna Niguel": "bg-indigo-400",
  "Dana Point": "bg-teal-400",
  "Mission Viejo": "bg-fuchsia-400",
  "Fort Fitness - Laguna Hills": "bg-rose-400",
};

const VIEW_LABELS: Record<CalendarViewMode, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

function ViewDropdown({
  mode,
  onChange,
}: {
  mode: CalendarViewMode;
  onChange: (v: CalendarViewMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm transition hover:border-slate-300 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
      >
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 select-none">View</span>
        <span className="text-sm font-medium text-slate-700">{VIEW_LABELS[mode]}</span>
        <svg
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select view"
          className="absolute right-0 z-50 mt-1.5 w-36 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg ring-1 ring-black/5"
        >
          <div className="py-1">
            {VIEW_OPTIONS.map((option) => {
              const isSelected = option === mode;
              return (
                <button
                  key={option}
                  role="option"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => { onChange(option); setOpen(false); }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition ${
                    isSelected ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="truncate">{VIEW_LABELS[option]}</span>
                  {isSelected && (
                    <svg className="ml-auto h-4 w-4 shrink-0 text-blue-600" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 8l4 4 6-7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function locationFilterLabel(selected: string[], locations: string[]): string {
  if (selected.length === 0 || selected.length === locations.length) return "All";
  if (selected.length === 1) return selected[0]!;
  return `${selected.length} locations`;
}

function LocationDropdown({
  locations,
  selected,
  onChange,
}: {
  locations: string[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const showAll = selected.length === 0 || selected.length === locations.length;
  const label = locationFilterLabel(selected, locations);

  function toggleLocation(loc: string) {
    const base = showAll ? [] : selected;
    const next = base.includes(loc) ? base.filter((l) => l !== loc) : [...base, loc];
    if (next.length === 0 || next.length === locations.length) {
      onChange([]);
      return;
    }
    onChange(next);
  }

  function selectAll() {
    onChange([]);
  }

  const selectedDots = showAll ? null : selected.length <= 3 ? selected : selected.slice(0, 2);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm transition hover:border-slate-300 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
      >
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 select-none">Location</span>
        {selectedDots ? (
          <span className="flex items-center gap-0.5" aria-hidden="true">
            {selectedDots.map((loc) => (
              <span key={loc} className={`h-2 w-2 rounded-full ${LOCATION_DOT[loc] ?? "bg-slate-400"}`} />
            ))}
            {selected.length > 3 ? (
              <span className="text-[10px] font-medium text-slate-500">+{selected.length - 2}</span>
            ) : null}
          </span>
        ) : null}
        <span className="max-w-[10rem] truncate text-sm font-medium text-slate-700">{label}</span>
        <svg
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Filter by location"
          aria-multiselectable="true"
          className="absolute right-0 z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg ring-1 ring-black/5"
        >
          <div className="py-1">
            <button
              role="option"
              aria-selected={showAll}
              type="button"
              onClick={selectAll}
              className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition ${
                showAll ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  showAll ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"
                }`}
                aria-hidden="true"
              >
                {showAll ? (
                  <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 8l4 4 6-7" />
                  </svg>
                ) : null}
              </span>
              <span className="h-2 w-2 shrink-0 rounded-full border border-slate-300" aria-hidden="true" />
              <span className="truncate">All locations</span>
            </button>
            {locations.map((loc) => {
              const isChecked = !showAll && selected.includes(loc);
              const dot = LOCATION_DOT[loc] ?? "bg-slate-400";
              return (
                <button
                  key={loc}
                  role="option"
                  aria-selected={isChecked}
                  type="button"
                  onClick={() => toggleLocation(loc)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition ${
                    isChecked ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      isChecked ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"
                    }`}
                    aria-hidden="true"
                  >
                    {isChecked ? (
                      <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 8l4 4 6-7" />
                      </svg>
                    ) : null}
                  </span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
                  <span className="truncate">{loc}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function MiniMonthPicker({
  monthAnchor,
  selectedDate,
  onPrevMonth,
  onNextMonth,
  onSelectDay,
}: {
  monthAnchor: Date;
  selectedDate: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDay: (day: Date) => void;
}) {
  const gridStart = startOfWeek(startOfMonth(monthAnchor), { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(monthAnchor), { weekStartsOn: 0 });
  const cells = eachDayOfInterval({ start: gridStart, end: gridEnd });

  return (
    <nav className="select-none" aria-label="Calendar">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800" id="mini-cal-month-label">
          {format(monthAnchor, "MMMM yyyy")}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onPrevMonth}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label={`Previous month, ${format(addMonths(monthAnchor, -1), "MMMM yyyy")}`}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label={`Next month, ${format(addMonths(monthAnchor, 1), "MMMM yyyy")}`}
          >
            ›
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {WEEKDAY_SHORT.map((label, i) => (
          <div key={`${label}-${i}`} className="py-1" aria-label={WEEKDAY_FULL[i]}>
            <span aria-hidden="true">{label}</span>
          </div>
        ))}
      </div>
      <div className="mt-0.5 grid grid-cols-7 gap-y-1">
        {cells.map((day) => {
          const outside = !isSameMonth(day, monthAnchor);
          const selected = isSameDay(day, selectedDate);
          const today = isToday(day);
          const dayLabel = format(day, "EEEE, MMMM d, yyyy");
          return (
            <div key={day.toISOString()} className="flex h-9 items-center justify-center">
              <button
                type="button"
                onClick={() => onSelectDay(day)}
                aria-label={dayLabel}
                aria-pressed={selected}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition ${
                  selected
                    ? "bg-blue-600 text-white shadow-sm"
                    : outside
                      ? "text-slate-400 hover:bg-slate-100"
                      : today
                        ? "font-semibold text-slate-900 ring-2 ring-blue-500/40 ring-offset-1 ring-offset-white hover:bg-slate-100"
                        : "text-slate-800 hover:bg-slate-100"
                }`}
              >
                <span aria-hidden="true">{format(day, "d")}</span>
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

export default function CalendarView({ leads, onLeadClick }: CalendarViewProps) {
  const [mode, setMode] = useState<CalendarViewMode>("day");
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [miniMonth, setMiniMonth] = useState(() => startOfMonth(new Date()));
  const [now, setNow] = useState(() => new Date());
  const [appointmentIndex, setAppointmentIndex] = useState<Record<string, { appointment_date: string; appointment_time: string | null }>>({});
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const leadIds = leads.map((l) => l.id).filter(Boolean);
    if (leadIds.length === 0) {
      setAppointmentIndex({});
      return;
    }

    async function loadAppointments() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase
          .from("appointments")
          .select("lead_id, appointment_date, appointment_time")
          .in("lead_id", leadIds);

        if (error) throw error;
        const next: Record<string, { appointment_date: string; appointment_time: string | null }> = {};
        for (const row of (data ?? []) as Array<{ lead_id: string | null; appointment_date: string | null; appointment_time: string | null }>) {
          if (!row.lead_id || !row.appointment_date) continue;
          next[String(row.lead_id)] = { appointment_date: String(row.appointment_date), appointment_time: row.appointment_time ?? null };
        }
        if (!cancelled) setAppointmentIndex(next);
      } catch {
        if (!cancelled) setAppointmentIndex({});
      }
    }

    void loadAppointments();
    return () => {
      cancelled = true;
    };
  }, [leads]);

  useEffect(() => {
    const anchorMonthStart = startOfMonth(anchorDate);
    setMiniMonth((current) => (isSameMonth(current, anchorDate) ? current : anchorMonthStart));
  }, [anchorDate]);

  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const lead of leads) {
      const loc = lead.preferred_location?.trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const entries = useMemo(
    () => leads.map((lead) => getEntry(lead, appointmentIndex[lead.id] ?? null)),
    [appointmentIndex, leads],
  );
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
    const filterActive =
      selectedLocations.length > 0 && selectedLocations.length < locations.length;
    if (filterActive) {
      const loc = entry.lead.preferred_location?.trim() ?? "";
      if (!selectedLocations.includes(loc)) return false;
    }
    if (mode === "month") return isSameMonth(entry.start, anchorDate) || isSameMonth(entry.start, start);
    return entry.start >= start && entry.start < end;
  }), [anchorDate, entries, end, locations.length, mode, selectedLocations, start]);

  const scheduledEntries = visibleEntries.filter((entry) => entry.hasSchedule);
  const allDayEntries = scheduledEntries.filter((entry) => entry.isAllDay);
  const timedEntries = scheduledEntries.filter((entry) => !entry.isAllDay);

  const today = new Date();

  const goPrevious = () => setAnchorDate((current) => getViewNavigation(current, mode, -1));
  const goNext = () => setAnchorDate((current) => getViewNavigation(current, mode, 1));

  const dayWeekGridTemplate = `72px repeat(${days.length}, minmax(0, 1fr))`;
  const timeGridRow = mode === "day" ? 1 : 2;

  return (
    <div className="flex min-h-[calc(100vh-80px)] flex-col bg-[#f0f4f8] px-3 py-4 md:px-6 md:py-6">
      <div className="mx-auto w-full max-w-[1600px] rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-stretch">
          <aside className="shrink-0 border-b border-slate-200 bg-slate-50/90 px-4 py-4 lg:w-[272px] lg:border-b-0 lg:border-r lg:border-slate-200 lg:px-4 lg:py-5 flex flex-col gap-5">
            <MiniMonthPicker
              monthAnchor={miniMonth}
              selectedDate={anchorDate}
              onPrevMonth={() => setMiniMonth((m) => addMonths(m, -1))}
              onNextMonth={() => setMiniMonth((m) => addMonths(m, 1))}
              onSelectDay={(day) => setAnchorDate(day)}
            />
            <div className="border-t border-slate-200 pt-4">
              <div className="mb-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {mode === "day" ? format(anchorDate, "EEE, MMM d") : "This period"} · Appointments
              </div>
              {scheduledEntries.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {scheduledEntries.map((entry) => {
                    const theme = entry.theme;
                    const aria = [
                      entry.isAllDay ? "All day" : formatEventTimeRange(entry.start, entry.end),
                      leadEventTitle(entry.lead),
                      entry.lead.full_name,
                      leadQueueAria(entry.lead),
                      leadLocationLine(entry.lead),
                      format(entry.start, "d MMM yyyy"),
                    ].join(", ");
                    return (
                      <button
                        key={entry.lead.id}
                        type="button"
                        onClick={() => onLeadClick(stripNotesForCalendar(entry.lead))}
                        aria-label={aria}
                        className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-medium transition hover:brightness-95 ${theme.bg} ${theme.text} ${theme.border}`}
                      >
                        <div className="truncate font-semibold">{entry.lead.full_name}</div>
                        <div className="truncate opacity-75">
                          {entry.isAllDay ? leadEventTitle(entry.lead) : `${formatCompactTime(entry.start)} · ${leadEventTitle(entry.lead)}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No appointments.</p>
              )}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 md:px-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnchorDate(new Date())}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Today
                </button>
                <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={goPrevious}
                    className="px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 border-r border-slate-200"
                    aria-label={mode === "day" ? "Previous day" : mode === "week" ? "Previous week" : "Previous month"}
                  >
                    ‹
                  </button>
                  <span
                    className="px-4 py-2 text-sm font-semibold text-slate-800 min-w-[10rem] text-center select-none"
                    aria-live="polite"
                  >
                    {formatRangeLabel(anchorDate, mode)}
                  </span>
                  <button
                    type="button"
                    onClick={goNext}
                    className="px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 border-l border-slate-200"
                    aria-label={mode === "day" ? "Next day" : mode === "week" ? "Next week" : "Next month"}
                  >
                    ›
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <LocationDropdown
                  locations={locations}
                  selected={selectedLocations}
                  onChange={setSelectedLocations}
                />

                <ViewDropdown mode={mode} onChange={setMode} />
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
                      const theme = entry.theme;
                      const title = leadEventTitle(entry.lead);
                      const timeRange = formatEventTimeRange(entry.start, entry.end);
                      return (
                        <div
                          key={entry.lead.id}
                          role="button"
                          tabIndex={0}
                          className={`cursor-pointer rounded-md border px-2 py-1 text-xs font-medium transition hover:brightness-95 ${theme.bg} ${theme.text} ${theme.border}`}
                          aria-label={buildTimedEventAriaLabel(entry)}
                          onClick={(event) => { event.stopPropagation(); onLeadClick(stripNotesForCalendar(entry.lead)); }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              event.stopPropagation();
                              onLeadClick(stripNotesForCalendar(entry.lead));
                            }
                          }}
                        >
                          <div className="truncate font-semibold leading-tight">{title}</div>
                          <div className="truncate text-[10px] tabular-nums opacity-85">{timeRange}</div>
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
              <div className="flex min-w-0 flex-1 flex-col">
                <div className={`w-full min-w-0 overflow-x-auto border-t border-slate-200 ${mode === "day" ? "pt-3" : ""}`}>
                  <div
                    className="grid w-full min-w-0 border-slate-200"
                    style={{ gridTemplateColumns: dayWeekGridTemplate }}
                  >
                    {mode !== "day" && (
                      <div
                        className="border-b border-r border-slate-200 bg-slate-50"
                        style={{ gridColumn: 1, gridRow: 1 }}
                      />
                    )}
                    {mode !== "day" && days.map((day, i) => {
                      const isLast = i === days.length - 1;
                      return (
                        <div
                          key={`hdr-${day.toISOString()}`}
                          className={`border-b border-r border-slate-200 px-2 py-1.5 text-center ${isToday(day) ? "bg-blue-50" : "bg-white"} ${isLast ? "border-r-0" : ""}`}
                          style={{ gridColumn: i + 2, gridRow: 1 }}
                        >
                          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{format(day, "EEE")}</div>
                          <div className={`mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${isToday(day) ? "bg-blue-600 text-white" : "text-slate-800"}`}>
                            {format(day, "d")}
                          </div>
                        </div>
                      );
                    })}

                    <div className="relative border-r border-slate-200 bg-white" style={{ gridColumn: 1, gridRow: timeGridRow }}>
                      {Array.from({ length: ((END_HOUR - START_HOUR) * 60) / MINUTES_PER_SLOT }).map((_, index) => {
                        const offsetMin = index * MINUTES_PER_SLOT;
                        const slotHour = START_HOUR + Math.floor(offsetMin / 60);
                        const slotMin = offsetMin % 60;
                        const isHourMark = slotMin === 0;
                        return (
                          <div
                            key={offsetMin}
                            className={`flex items-center justify-end border-b border-slate-100 pr-1.5 text-[10px] leading-none tabular-nums ${
                              isHourMark ? "font-semibold text-slate-500" : "font-normal text-slate-400"
                            }`}
                            style={{ height: SLOT_HEIGHT }}
                          >
                            {isHourMark
                              ? formatHourGutterLabel(slotHour)
                              : formatHalfHourGutterLabel(slotHour)}
                          </div>
                        );
                      })}
                    </div>

                    {days.map((day, i) => {
                      const isLast = i === days.length - 1;
                      const dayEntries = timedEntries.filter((entry) => isSameDay(entry.start, day));
                      const dayStart = setMilliseconds(setSeconds(setMinutes(setHours(day, START_HOUR), 0), 0), 0);
                      const slots = ((END_HOUR - START_HOUR) * 60) / MINUTES_PER_SLOT;
                      const nowLineTop = isSameDay(day, today) ? ((differenceInMinutes(now, dayStart) / MINUTES_PER_SLOT) * SLOT_HEIGHT) : null;
                      return (
                        <div
                          key={`col-${day.toISOString()}`}
                          className={`relative min-w-0 border-r border-slate-200 ${isToday(day) ? "bg-blue-50/30" : "bg-white"} ${isLast ? "border-r-0" : ""}`}
                          style={{ gridColumn: i + 2, gridRow: timeGridRow, height: slots * SLOT_HEIGHT }}
                        >
                          {Array.from({ length: slots }).map((_, index) => (
                            <div key={index} className="border-b border-slate-100" style={{ height: SLOT_HEIGHT }} />
                          ))}

                          {nowLineTop != null && nowLineTop >= 0 && nowLineTop <= slots * SLOT_HEIGHT ? (
                            <div className="absolute left-0 right-0 z-20" style={{ top: nowLineTop }}>
                              <div className="h-px bg-red-500" />
                              <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-red-500" />
                            </div>
                          ) : null}

                          {dayEntries.map((entry, j) => {
                            const minutesFromStart = Math.max(0, differenceInMinutes(entry.start, dayStart));
                            const top = (minutesFromStart / MINUTES_PER_SLOT) * SLOT_HEIGHT;
                            const height = Math.max(SLOT_HEIGHT, (differenceInMinutes(entry.end, entry.start) / MINUTES_PER_SLOT) * SLOT_HEIGHT);
                            const theme = entry.theme;
                            const title = leadEventTitle(entry.lead);
                            const timeRange = formatEventTimeRange(entry.start, entry.end);
                            return (
                              <button
                                key={entry.lead.id + j}
                                type="button"
                                onClick={() => onLeadClick(stripNotesForCalendar(entry.lead))}
                                aria-label={buildTimedEventAriaLabel(entry)}
                                className={`absolute left-1 right-1 z-10 flex min-h-0 flex-col gap-0 rounded-md border px-1.5 py-0.5 text-left shadow-sm transition hover:brightness-95 ${theme.bg} ${theme.text} ${theme.border} ${height < SLOT_HEIGHT * 1.75 ? "text-[9px] leading-tight" : "text-[10px]"}`}
                                style={{ top, height }}
                              >
                                <div className="truncate font-semibold leading-tight">{title}</div>
                                <div className={`truncate tabular-nums opacity-90 ${height < SLOT_HEIGHT * 1.75 ? "text-[9px]" : "text-[10px]"}`}>{timeRange}</div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}