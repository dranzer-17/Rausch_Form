"use client";

import { useState } from "react";
import { PREFERRED_LOCATIONS, SERVICE_OPTIONS } from "@/lib/inquiry-schema";

const PHONE_COUNTRIES = [
  { code: "US", dial: "+1", flag: "🇺🇸", placeholder: "(949) 555-0123", pattern: "\\(\\d{3}\\) \\d{3}-\\d{4}", title: "Enter your 10-digit US phone number." },
  { code: "IN", dial: "+91", flag: "🇮🇳", placeholder: "98765 43210", pattern: "\\d{5} \\d{5}", title: "Enter your 10-digit Indian mobile number." },
] as const;

type PhoneCountry = (typeof PHONE_COUNTRIES)[number]["code"];

// Pasted numbers often carry the country code ("+91 98205 37790", "+1 949…") or a
// leading trunk 0. Drop those so the last digits are not cut off at 10.
function nationalDigits(value: string, country: PhoneCountry) {
  let digits = value.replace(/\D/g, "");
  const dial = (PHONE_COUNTRIES.find((c) => c.code === country) ?? PHONE_COUNTRIES[0]).dial.slice(1);
  if (digits.length > 10 && digits.startsWith(dial)) digits = digits.slice(dial.length);
  if (digits.length > 10 && digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  return digits.slice(0, 10);
}

// "+91…" / "+1…" in pasted text tells us the country; null when it is not clear.
function countryFromPaste(text: string): PhoneCountry | null {
  const compact = text.replace(/[^\d+]/g, "");
  if (compact.startsWith("+91") || compact.startsWith("0091")) return "IN";
  if (compact.startsWith("+1") || compact.startsWith("001")) return "US";
  return null;
}

function formatPhoneInput(value: string, country: PhoneCountry) {
  const digits = nationalDigits(value, country);
  if (country === "IN") return digits.length <= 5 ? digits : `${digits.slice(0, 5)} ${digits.slice(5)}`;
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
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("US");
  const country = PHONE_COUNTRIES.find((c) => c.code === phoneCountry) ?? PHONE_COUNTRIES[0];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    setMessage(null);

    const form = e.currentTarget;
    const fd = new FormData(form);

    const payload = {
      full_name: String(fd.get("full_name") ?? ""),
      email: String(fd.get("email") ?? ""),
      phone: `${country.dial}${stripPhoneFormat(String(fd.get("phone") ?? ""))}`,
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
              <select
                id="phone_country"
                aria-label="Country code"
                value={phoneCountry}
                onChange={(e) => {
                  const next = e.target.value as PhoneCountry;
                  setPhoneCountry(next);
                  const input = e.currentTarget.form?.elements.namedItem("phone");
                  if (input instanceof HTMLInputElement) input.value = formatPhoneInput(input.value, next);
                }}
              >
                {PHONE_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.flag} {c.dial}</option>
                ))}
              </select>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                autoComplete="tel-national"
                inputMode="numeric"
                pattern={country.pattern}
                title={country.title}
                placeholder={country.placeholder}
                onPaste={(e) => {
                  const text = e.clipboardData.getData("text");
                  const next = countryFromPaste(text) ?? phoneCountry;
                  e.preventDefault();
                  setPhoneCountry(next);
                  e.currentTarget.value = formatPhoneInput(text, next);
                }}
                onInput={(e) => { e.currentTarget.value = formatPhoneInput(e.currentTarget.value, phoneCountry); }}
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
