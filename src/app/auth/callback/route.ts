import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/validation";

/** E-posta linkleri ve Google/Discord girişi buraya döner. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  const code = params.get("code");
  const to = (path: string) => NextResponse.redirect(siteUrl() + path);
  if (code) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: profile } = await supabase.from("profiles").select("username").eq("id", data.user.id).maybeSingle();
      if (next !== "/") return to(next);
      return to(profile?.username ? `/${profile.username}` : "/welcome");
    }
  }
  if (next === "/reset-password") return to("/forgot-password?m=expired");
  // Link başka bir tarayıcıda açıldıysa adres doğrulanmıştır ama oturum burada başlatılamaz.
  return to(params.get("error") === "access_denied" && !params.get("error_code") ? "/login?m=oauth" : "/login?m=verify");
}
