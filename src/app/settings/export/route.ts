import { getSession } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET() {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const { data: items, error } = await (await supabaseServer()).from("items").select("*").eq("user_id", session.id).order("created_at");
  if (error) return new Response(null, { status: 500 });
  return new Response(JSON.stringify({ email: session.email, profile: session.profile, items }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="maywish.json"',
      "cache-control": "no-store",
    },
  });
}
