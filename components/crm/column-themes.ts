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
    title: "New Leads",
    accentBar: "bg-slate-400",
    columnBg: "bg-[#edeef1]",
    bandBg: "bg-blue-50",
    bandText: "text-blue-700",
    cardBorder: "border-transparent",
    badgeBg: "bg-slate-100",
    badgeText: "text-slate-700",
    countBg: "bg-slate-200",
    countText: "text-slate-700",
  },
  in_progress: {
    title: "In Progress",
    accentBar: "bg-orange-400",
    columnBg: "bg-[#edeef1]",
    bandBg: "bg-orange-50",
    bandText: "text-orange-700",
    cardBorder: "border-transparent",
    badgeBg: "bg-slate-100",
    badgeText: "text-slate-700",
    countBg: "bg-slate-200",
    countText: "text-slate-700",
  },
  manual_follow_up: {
    title: "Follow-Up",
    accentBar: "bg-emerald-500",
    columnBg: "bg-[#edeef1]",
    bandBg: "bg-emerald-50",
    bandText: "text-emerald-700",
    cardBorder: "border-transparent",
    badgeBg: "bg-slate-100",
    badgeText: "text-slate-700",
    countBg: "bg-slate-200",
    countText: "text-slate-700",
  },
  message_sent: {
    title: "SMS Sent",
    accentBar: "bg-sky-500",
    columnBg: "bg-[#edeef1]",
    bandBg: "bg-sky-50",
    bandText: "text-sky-700",
    cardBorder: "border-transparent",
    badgeBg: "bg-slate-100",
    badgeText: "text-slate-700",
    countBg: "bg-slate-200",
    countText: "text-slate-700",
  },
  complete: {
    title: "Complete",
    accentBar: "bg-violet-500",
    columnBg: "bg-[#edeef1]",
    bandBg: "bg-violet-50",
    bandText: "text-violet-700",
    cardBorder: "border-transparent",
    badgeBg: "bg-slate-100",
    badgeText: "text-slate-700",
    countBg: "bg-slate-200",
    countText: "text-slate-700",
  },
};

export const COLUMN_ORDER: QueueStatus[] = [
  "new",
  "in_progress",
  "message_sent",
  "manual_follow_up",
  "complete",
];
