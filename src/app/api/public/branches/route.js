import { createClient } from "@supabase/supabase-js";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: "Public branch lookup is not configured." }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await supabase
    .from("branches")
    .select("id, code, name, city")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("code");

  if (error) {
    console.error("Could not load public registration branches:", error.message);
    return Response.json({ error: "Could not load available branches." }, { status: 500 });
  }

  return Response.json(
    { branches: data ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
