import { Metadata } from "next";
import KanbanBoard from "@/components/crm/KanbanBoard";
import { fetchLeadGroups } from "@/lib/leads";
import { LeadGroups } from "@/types/lead";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Lead Pipeline | Rausch PT CRM",
  description: "Internal CRM dashboard — track and manage new patient leads.",
};

const FALLBACK: LeadGroups = { new: [], in_progress: [], complete: [], manual_follow_up: [] };

export default async function CrmDashboardPage() {
  let initialGroups = FALLBACK;
  let initialError: string | null = null;

  try {
    initialGroups = await fetchLeadGroups();
  } catch (err) {
    console.error("CRM initial fetch failed:", err);
    initialError = "Database is temporarily unreachable. Use the refresh button to retry.";
  }

  return (
    <KanbanBoard
      initialGroups={initialGroups}
      initialError={initialError}
    />
  );
}
