import Image from "next/image";
import { CalendarDays, Loader2, RefreshCw } from "lucide-react";
import type { LeadStats } from "@/types/lead";

const LOGO = "https://rauschpt.net/wp-content/uploads/2025/02/logo.png";

interface CrmTopBarProps {
  stats: LeadStats;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export default function CrmTopBar({ stats, isRefreshing, onRefresh }: CrmTopBarProps) {
  return (
    <header className="sticky top-0 z-40 shadow-[0_2px_16px_rgba(0,0,0,0.10)]">

      {/* ── Top strip: mirrors rauschpt.net navy location bar ── */}
      <div className="bg-[#003b95] px-4 py-1.5">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
            Rausch PT &nbsp;&bull;&nbsp; Lead Management
          </p>
          {/* Pulsing live indicator */}
          <span className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/50">
              Live
            </span>
          </span>
        </div>
      </div>

      {/* ── Main header: white, logo + stats + refresh (like rauschpt.net main bar) ── */}
      <div className="border-b border-zinc-100 bg-white px-4 py-2.5 md:py-3">
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 md:gap-5">

          {/* Logo — same source as SiteHeader */}
          <a
            href="https://rauschpt.net/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
            aria-label="Rausch PT website"
          >
            <Image
              src={LOGO}
              alt="Rausch Physical Therapy & Wellness"
              width={180}
              height={46}
              className="h-8 w-auto md:h-10"
              priority
            />
          </a>

          {/* Divider + CRM label */}
          <div className="hidden shrink-0 items-center gap-2.5 sm:flex">
            <span className="h-7 w-px bg-zinc-200" aria-hidden />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
              CRM
            </span>
          </div>

          {/* Stat chips — hidden on mobile, visible from md and up */}
          <div className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] md:flex md:gap-2">
            <StatChip value={stats.total}          label="Total"       dot="bg-[#003b95]" bg="bg-blue-50/80"    text="text-[#003b95]" />
            <StatChip value={stats.new}            label="New"         dot="bg-teal-500"  bg="bg-teal-50/80"   text="text-teal-800" />
            <StatChip value={stats.in_progress}    label="In Progress" dot="bg-[#f4911e]" bg="bg-orange-50/80" text="text-orange-800" />
            <StatChip value={stats.manual_follow_up} label="Follow-Up" dot="bg-rose-600" bg="bg-rose-50/80"  text="text-rose-800" />
            <StatChip value={stats.complete}       label="Complete"    dot="bg-emerald-500" bg="bg-emerald-50/80" text="text-emerald-800" />
            <span className="ml-1 hidden shrink-0 items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-500 ring-1 ring-zinc-200/80 xl:inline-flex">
              <CalendarDays className="h-3 w-3 text-zinc-400" strokeWidth={2} />
              Today:&nbsp;<strong>{stats.today}</strong>
            </span>
          </div>

          {/* Refresh — styled like rauschpt.net "Book Now" pill button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh leads"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#f4911e] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-orange-500 active:scale-95 disabled:opacity-60 md:px-5 md:py-2 md:text-sm"
          >
            {isRefreshing
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Refresh</span>
          </button>

        </div>
      </div>
    </header>
  );
}

function StatChip({
  value,
  label,
  dot,
  bg,
  text,
}: {
  value: number;
  label: string;
  dot: string;
  bg: string;
  text: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ring-1 ring-inset ring-zinc-200/60 ${bg} ${text}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span className="font-bold tabular-nums">{value}</span>
      <span className="hidden font-medium opacity-70 sm:inline">{label}</span>
    </span>
  );
}
