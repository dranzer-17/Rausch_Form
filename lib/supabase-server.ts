import { createClient, SupabaseClient } from "@supabase/supabase-js";

function getServerSupabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL and a Supabase key (SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY).",
    );
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function insertLead(row: {
  full_name: string;
  email: string;
  phone: string;
  service_of_interest: string;
  preferred_location: string;
  source_campaign: string | null;
  queue_status: "new";
  call_attempts: number;
}) {
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("leads").insert(row).select("id").single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}
