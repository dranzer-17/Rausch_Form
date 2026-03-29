import type { QueueStatus } from "@/types/lead";

export interface ColumnTheme {
  title: string;
  /** Header accent bar colour (Tailwind bg class) */
  accentBar: string;
  /** Column background */
  columnBg: string;
  /** Card top service-band background + text */
  bandBg: string;
  bandText: string;
  /** Card border accent */
  cardBorder: string;
  /** Inline badge (call-attempts etc.) */
  badgeBg: string;
  badgeText: string;
  /** Column count chip */
  countBg: string;
  countText: string;
}

export const COLUMN_THEMES: Record<QueueStatus, ColumnTheme> = {
  new: {
    title: "New",
    accentBar: "bg-[#003b95]",
    columnBg: "bg-slate-100",
    bandBg: "bg-[#003b95]/8",
    bandText: "text-[#003b95]",
    cardBorder: "border-l-[#003b95]",
    badgeBg: "bg-blue-50",
    badgeText: "text-[#003b95]",
    countBg: "bg-[#003b95]",
    countText: "text-white",
  },
  in_progress: {
    title: "In Progress",
    accentBar: "bg-[#f4911e]",
    columnBg: "bg-orange-50/80",
    bandBg: "bg-[#f4911e]/10",
    bandText: "text-orange-800",
    cardBorder: "border-l-[#f4911e]",
    badgeBg: "bg-orange-50",
    badgeText: "text-orange-800",
    countBg: "bg-[#f4911e]",
    countText: "text-white",
  },
  manual_follow_up: {
    title: "Follow-Up",
    accentBar: "bg-rose-600",
    columnBg: "bg-rose-50/60",
    bandBg: "bg-rose-100/60",
    bandText: "text-rose-900",
    cardBorder: "border-l-rose-600",
    badgeBg: "bg-rose-50",
    badgeText: "text-rose-900",
    countBg: "bg-rose-600",
    countText: "text-white",
  },
  complete: {
    title: "Complete",
    accentBar: "bg-emerald-600",
    columnBg: "bg-emerald-50/60",
    bandBg: "bg-emerald-100/60",
    bandText: "text-emerald-900",
    cardBorder: "border-l-emerald-600",
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-900",
    countBg: "bg-emerald-600",
    countText: "text-white",
  },
};

export const COLUMN_ORDER: QueueStatus[] = [
  "new",
  "in_progress",
  "manual_follow_up",
  "complete",
];
