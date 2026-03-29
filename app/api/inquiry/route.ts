import { NextResponse } from "next/server";
import { inquiryBodySchema } from "@/lib/inquiry-schema";
import { insertLead } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = inquiryBodySchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.flatten().fieldErrors;
    const message =
      Object.values(first).flat()[0] ?? "Please check the form and try again.";
    return NextResponse.json({ error: message, fields: first }, { status: 400 });
  }

  const body = parsed.data;

  try {
    await insertLead({
      full_name: body.full_name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      service_of_interest: body.service_of_interest.trim(),
      preferred_location: body.preferred_location,
      source_campaign: body.source_campaign ?? null,
      queue_status: "new",
      call_attempts: 0,
    });
  } catch (err) {
    console.error("insertLead failed", err);
    return NextResponse.json(
      { error: "We could not save your request. Please try again or call the clinic." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
