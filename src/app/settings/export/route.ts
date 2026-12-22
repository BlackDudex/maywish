import { getSession } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET() {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const supabase = await supabaseServer();
  const [{ data: items, error }, { data: lists, error: listError }] = await Promise.all([
    supabase.from("items").select("*").eq("user_id", session.id).order("created_at"),
    supabase.from("lists").select("*").eq("user_id", session.id).order("created_at"),
  ]);
  if (error || listError) return new Response(null, { status: 500 });
  return new Response(JSON.stringify({ email: session.email, profile: session.profile, lists, items }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="maywish.json"',
      "cache-control": "no-store",
    },
  });
}
