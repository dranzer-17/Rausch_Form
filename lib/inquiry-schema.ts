import { z } from "zod";

export const PREFERRED_LOCATIONS = [
  "Laguna Niguel",
  "Dana Point",
  "Mission Viejo",
  "Fort Fitness - Laguna Hills",
] as const;

/** Matches primary offerings on https://rauschpt.net/ */
export const SERVICE_OPTIONS = [
  "Physical Therapy",
  "Rx Massage",
  "Pelvic Health PT",
  "StretchFix",
  "Wellness Program",
  "Chiropractic Services",
  "General inquiry",
  "Other",
] as const;

export const inquiryBodySchema = z.object({
  full_name: z.string().trim().min(1, "Full name is required.").max(200),
  email: z.string().trim().email("Enter a valid email."),
  phone: z.string().trim().min(1, "Phone number is required.").max(50),
  service_of_interest: z.string().trim().min(1, "Service of interest is required.").max(200),
  preferred_location: z.enum(PREFERRED_LOCATIONS, {
    errorMap: () => ({ message: "Choose a location." }),
  }),
  source_campaign: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
});

export type InquiryBody = z.infer<typeof inquiryBodySchema>;
