import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Lead Dashboard | Rausch PT · Perform Practice Solutions" };

export default async function CrmDashboardPage({ params }: { params: Promise<{ route?: string[] }> }) {
  const { route } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent("/crm-dashboard" + (route?.length ? "/" + route.join("/") : ""))}`);

  const email = user.email ?? "staff";
  const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? email.split("@")[0]);
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const staffUser = { userId: user.id, employeeId: user.id, displayName, role: "super_admin" as const };
  const staff = [{ user_id: user.id, employee_id: user.id, display_name: displayName, role: "super_admin" as const }];

  return <DashboardShell user={staffUser} staff={staff} />;
}
