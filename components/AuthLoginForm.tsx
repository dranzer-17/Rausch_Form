"use client";

import { FormEvent, useState } from "react";

function safeNextPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//")) return "/crm-dashboard";
  // Browsers treat "\\" like "/" and drop tabs/newlines, so "/\\evil" or "/<tab>/evil" would leave the site.
  if (/[\\\x00-\x1f]/.test(value)) return "/crm-dashboard";
  return value;
}

const SIGN_IN_ATTEMPTS = 3;
const SIGN_IN_TIMEOUT_MS = 20000;

type SignInResult = { status: number; error?: string };

// Resolves to null on network error or timeout, so the button never stays stuck.
async function postSignIn(email: string, password: string): Promise<SignInResult | null> {
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      credentials: "same-origin",
      signal: AbortSignal.timeout(SIGN_IN_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    return { status: response.status, error: body.error };
  } catch {
    return null;
  }
}

export default function AuthLoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    for (let attempt = 1; attempt <= SIGN_IN_ATTEMPTS; attempt++) {
      const result = await postSignIn(email.trim(), password);
      if (result?.status === 200) {
        // Full page load so the new session cookie is sent with the dashboard request.
        window.location.assign(safeNextPath(next));
        return;
      }
      // 4xx = wrong email/password or too many tries; retrying will not help.
      if (result && result.status >= 400 && result.status < 500) {
        setError(result.error || "Unable to sign in. Please check your credentials.");
        setIsLoading(false);
        return;
      }
      if (attempt < SIGN_IN_ATTEMPTS) await new Promise((r) => setTimeout(r, attempt * 1500));
    }
    setError("The sign-in server is slow or not responding right now. Please wait a minute and try again.");
    setIsLoading(false);
  }

  return (
    <form onSubmit={onSubmit} className="login-form">
      <label className="field-label">
        Email
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field-label">
        Password
        <span className="password-field">
          <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"}>
            {showPassword ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.9M6.6 6.6C3.6 8.6 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m2 2 20 20" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
            )}
          </button>
        </span>
      </label>
      {error ? <p className="login-error">{error}</p> : null}
      <button type="submit" className="primary" disabled={isLoading}>{isLoading ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
