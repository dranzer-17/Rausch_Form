"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, LayoutGrid, Loader2, LogOut, RefreshCw } from "lucide-react";
import type { CallDirection, LeadStats } from "@/types/lead";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export type DashboardViewMode = "kanban" | "calendar";

const LOGO = "https://rauschpt.net/wp-content/uploads/2025/02/logo.png";

interface CrmTopBarProps {
  stats: LeadStats;
  isRefreshing: boolean;
  onRefresh: () => void;
  direction: CallDirection;
  onDirectionChange: (direction: CallDirection) => void;
  viewMode: DashboardViewMode;
  onViewModeChange: (viewMode: DashboardViewMode) => void;
}

export default function CrmTopBar({
  stats,
  isRefreshing,
  onRefresh,
  direction,
  onDirectionChange,
  viewMode,
  onViewModeChange,
}: CrmTopBarProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
    } finally {
      router.replace("/auth/login");
      router.refresh();
      setIsLoggingOut(false);
    }
  };

  const progressLabel = direction === "inbound" ? "Discovery" : "In Progress";
  const completeLabel = direction === "inbound" ? "Won" : "Complete";
  const showDemo = direction === "inbound";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-[#f3f4f6]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-3 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="text-xs text-slate-400" aria-hidden>::</span>
          <h1 className="rounded-md bg-slate-700 px-2 py-1 text-xs font-semibold text-white">Leads</h1>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-white px-1.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
            {stats.total}
          </span>

          <div className="hidden items-center gap-1.5 md:flex">
            <StatChip value={stats.new} label="New Leads" />
            <StatChip value={stats.in_progress} label={progressLabel} />
            {showDemo && <StatChip value={stats.manual_follow_up} label="Demo" />}
            <StatChip value={stats.complete} label={completeLabel} />
            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200">
              <CalendarDays className="h-3 w-3" strokeWidth={2} />
              {stats.today} today
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {([
              { key: "kanban" as const, label: "Board", icon: LayoutGrid },
              { key: "calendar" as const, label: "Calendar", icon: CalendarDays },
            ]).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => onViewModeChange(key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-semibold transition-all ${
                  viewMode === key
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:bg-white/60 hover:text-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {(["outbound", "inbound"] as CallDirection[]).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => onDirectionChange(dir)}
                className={`rounded-md px-3 py-1 text-[11px] font-semibold capitalize transition-all ${
                  direction === dir
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:bg-white/60 hover:text-slate-700"
                }`}
              >
                {dir}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh leads"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
          >
            {isRefreshing
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <RefreshCw className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label="Logout"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-red-50 px-2.5 text-xs font-medium text-red-700 ring-1 ring-red-200 transition hover:bg-red-100 disabled:opacity-60"
          >
            {isLoggingOut ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
            Logout
          </button>

          <a
            href="https://rauschpt.net/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden shrink-0 md:block"
            aria-label="Rausch PT website"
          >
            <Image
              src={LOGO}
              alt="Rausch Physical Therapy & Wellness"
              width={130}
              height={32}
              className="h-7 w-auto opacity-80"
              priority
            />
          </a>
        </div>
      </div>
    </header>
  );
}

function StatChip({ value, label }: { value: number; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white px-2 py-1 text-[11px] ring-1 ring-slate-200">
      <span className="font-semibold tabular-nums text-slate-700">{value}</span>
      <span className="font-medium text-slate-500">{label}</span>
    </span>
  );
}