import { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthLoginForm from "@/components/AuthLoginForm";
import { getAuthenticatedUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Staff Sign In | Rausch PT · Perform Practice Solutions",
  description: "Secure sign-in for CRM dashboard access.",
};

function safeNextPath(value: string | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/crm-dashboard";
  // Browsers treat "\\" like "/" and drop tabs/newlines, so "/\\evil" or "/<tab>/evil" would leave the site.
  if (/[\\\x00-\x1f]/.test(value)) return "/crm-dashboard";
  return value;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(next);
  if (await getAuthenticatedUser()) redirect(nextPath);

  return (
    <main className="login-page">
      <div className="login-card">
        <span className="client-logo login-logo" aria-hidden="true" />
        <h1>Staff sign in</h1>
        <p className="login-hint">Sign in to open the Rausch PT lead dashboard.</p>
        <AuthLoginForm next={nextPath} />
      </div>
    </main>
  );
}
