"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, LogOut, RefreshCw } from "lucide-react";
import type { CallDirection, LeadStats } from "@/types/lead";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

const LOGO = "https://rauschpt.net/wp-content/uploads/2025/02/logo.png";

interface CrmTopBarProps {
  stats: LeadStats;
  isRefreshing: boolean;
  onRefresh: () => void;
  direction: CallDirection;
  onDirectionChange: (direction: CallDirection) => void;
}

export default function CrmTopBar({
  stats,
  isRefreshing,
  onRefresh,
  direction,
  onDirectionChange,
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

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-[#f3f4f6]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-3 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="text-xs text-slate-400" aria-hidden>
            ::
          </span>
          <h1 className="rounded-md bg-slate-700 px-2 py-1 text-xs font-semibold text-white">Leads</h1>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-white px-1.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
            {stats.total}
          </span>

          <div className="hidden items-center gap-1.5 md:flex">
            <StatChip value={stats.new} label="New" />
            <StatChip value={stats.in_progress} label={direction === "outreach" ? "In Progress" : "Discovery"} />
            {direction !== "outreach" ? <StatChip value={stats.manual_follow_up} label="Demo" /> : null}
            <StatChip value={stats.complete} label={direction === "outreach" ? "Complete" : "Won"} />
            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200">
              <CalendarDays className="h-3 w-3" strokeWidth={2} />
              {stats.today} today
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => onDirectionChange("outbound")}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                direction === "outbound"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Outbound
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange("inbound")}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                direction === "inbound"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Inbound
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange("outreach")}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                direction === "outreach"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Outreach
            </button>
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
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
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

function StatChip({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white px-2 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200">
      <span className="font-semibold tabular-nums text-slate-700">{value}</span>
      <span className="font-medium text-slate-500">{label}</span>
    </span>
  );
}
