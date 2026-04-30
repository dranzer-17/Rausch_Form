"use client";

import { useState } from "react";
import { PREFERRED_LOCATIONS, SERVICE_OPTIONS } from "@/lib/inquiry-schema";

function formatPhoneInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits.length ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function stripPhoneFormat(value: string) {
  return value.replace(/\D/g, "");
}

export default function InquiryForm() {
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    setMessage(null);

    const form = e.currentTarget;
    const fd = new FormData(form);

    const payload = {
      full_name: String(fd.get("full_name") ?? ""),
      email: String(fd.get("email") ?? ""),
      phone: `+1${stripPhoneFormat(String(fd.get("phone") ?? ""))}`,
      service_of_interest: String(fd.get("service_of_interest") ?? ""),
      preferred_location: String(fd.get("preferred_location") ?? ""),
      source_campaign: String(fd.get("source_campaign") ?? ""),
    };

    try {
      const res = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Something went wrong.");
        return;
      }

      setStatus("success");
      setMessage("Thank you — we will get back to you soon.");
      form.reset();
      // Notify other open clients (CRM dashboard) that a new lead was created
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("lead:created"));
        }
      } catch (e) {
        // no-op
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  const labelClass = "mb-1 block text-sm font-semibold text-rausch-navy";
  const fieldClass =
    "w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-rausch-navy focus:ring-2 focus:ring-rausch-navy/20";

  return (
    <div className="rounded-lg bg-white p-6 shadow-card sm:p-8">
      <h2 className="text-xl font-bold text-rausch-navy sm:text-2xl">Rausch Physical Therapy — New Patient Inquiry</h2>
      <p className="mt-2 text-sm text-slate-600">We will get back to you soon.</p>

      {status === "success" ? (
        <div className="mt-6 space-y-4">
          <div
            className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
            role="status"
          >
            {message}
          </div>
          <button
            type="button"
            className="text-sm font-semibold text-rausch-navy underline-offset-2 hover:underline"
            onClick={() => {
              setStatus("idle");
              setMessage(null);
            }}
          >
            Submit another inquiry
          </button>
        </div>
      ) : (
        <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
          <div>
            <label htmlFor="full_name" className={labelClass}>
              Full Name <span className="text-red-600">*</span>
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              required
              autoComplete="name"
              placeholder="John Asher"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="email" className={labelClass}>
              Email <span className="text-red-600">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="abc@gmail.com"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="phone" className={labelClass}>
              Phone Number <span className="text-red-600">*</span>
            </label>
            <div className="flex rounded-md border border-slate-200 shadow-sm focus-within:border-rausch-navy focus-within:ring-2 focus-within:ring-rausch-navy/20">
              <span className="flex shrink-0 items-center gap-1.5 rounded-l-md border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-600 select-none">
                🇺🇸 +1 <span className="hidden sm:inline">USA</span>
              </span>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                inputMode="numeric"
                pattern="\(\d{3}\) \d{3}-\d{4}"
                title="Enter your 10-digit US phone number."
                placeholder="(949) 555-0123"
                className="min-w-0 flex-1 rounded-r-md bg-white px-3 py-2.5 text-slate-900 outline-none"
                onInput={(e) => {
                  e.currentTarget.value = formatPhoneInput(e.currentTarget.value);
                }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="service_of_interest" className={labelClass}>
              Service of Interest <span className="text-red-600">*</span>
            </label>
            <select id="service_of_interest" name="service_of_interest" required className={fieldClass}>
              <option value="">Select a service</option>
              {SERVICE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="preferred_location" className={labelClass}>
              Preferred Location <span className="text-red-600">*</span>
            </label>
            <select id="preferred_location" name="preferred_location" required className={fieldClass}>
              <option value="">Select a location</option>
              {PREFERRED_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="source_campaign" className={labelClass}>
              Source Campaign
            </label>
            <input
              id="source_campaign"
              name="source_campaign"
              type="text"
              placeholder="How did you hear about us?"
              className={fieldClass}
            />
          </div>

          {status === "error" && message ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {message}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={status === "submitting"}
            className="w-full rounded-md bg-rausch-orange px-4 py-3 text-base font-bold text-white shadow-md transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto sm:px-10"
          >
            {status === "submitting" ? "Submitting…" : "Submit inquiry"}
          </button>
        </form>
      )}
    </div>
  );
}
