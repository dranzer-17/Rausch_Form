import { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthLoginForm from "@/components/AuthLoginForm";
import { getAuthenticatedUser } from "@/lib/supabase-auth";

export const metadata: Metadata = {
  title: "CRM Login | Rausch PT",
  description: "Secure sign-in for CRM dashboard access.",
};

function safeNextPath(value: string | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/crm-dashboard";
  }
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  const nextPath = safeNextPath(searchParams?.next);
  const user = await getAuthenticatedUser();

  if (user) {
    redirect(nextPath);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="mx-auto w-full max-w-md rounded-2xl bg-white p-6 shadow-lg sm:p-8">
        <h1 className="text-2xl font-semibold text-slate-900">CRM Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in to open the Kanban dashboard.</p>
        <div className="mt-6">
          <AuthLoginForm next={nextPath} />
        </div>
      </div>
    </main>
  );
}