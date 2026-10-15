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
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <section className="panel inquiry-card" aria-labelledby="inquiry-title">
      <header className="inquiry-head">
        <h1 id="inquiry-title">New Patient Inquiry</h1>
        <p>Rausch Physical Therapy &amp; Wellness — we will get back to you soon.</p>
      </header>

      {status === "success" ? (
        <div className="inquiry-success" role="status">
          <span className="inquiry-check" aria-hidden="true">✓</span>
          <div>
            <strong>{message}</strong>
          </div>
          <button type="button" className="secondary" onClick={() => { setStatus("idle"); setMessage(null); }}>
            Submit another inquiry
          </button>
        </div>
      ) : (
        <form className="form-grid inquiry-form" onSubmit={onSubmit} noValidate>
          <label className="form-field-full">
            <span>Full name <em>*</em></span>
            <input id="full_name" name="full_name" type="text" required autoComplete="name" placeholder="John Asher" />
          </label>

          <label>
            <span>Email <em>*</em></span>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder="abc@gmail.com" />
          </label>

          <label>
            <span>Phone number <em>*</em></span>
            <span className="phone-field">
              <i>🇺🇸 +1</i>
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
                onInput={(e) => { e.currentTarget.value = formatPhoneInput(e.currentTarget.value); }}
              />
            </span>
          </label>

          <label className="form-select-field">
            <span>Service of interest <em>*</em></span>
            <select id="service_of_interest" name="service_of_interest" required defaultValue="">
              <option value="">Select a service</option>
              {SERVICE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>

          <label className="form-select-field">
            <span>Preferred location <em>*</em></span>
            <select id="preferred_location" name="preferred_location" required defaultValue="">
              <option value="">Select a location</option>
              {PREFERRED_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
            </select>
          </label>

          <label className="form-field-full">
            <span>Source campaign</span>
            <input id="source_campaign" name="source_campaign" type="text" placeholder="How did you hear about us?" />
          </label>

          {status === "error" && message ? <p className="login-error form-field-full" role="alert">{message}</p> : null}

          <div className="form-field-full inquiry-actions">
            <button type="submit" className="primary" disabled={status === "submitting"}>
              {status === "submitting" ? "Submitting…" : "Submit inquiry"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
