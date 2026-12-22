import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Look } from "./look";
import { supabaseServer } from "./supabase/server";

export type Profile = {
  id: string;
  username: string | null;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  is_public: boolean;
  show_prices: boolean;
  created_at: string;
} & Look;
export type Member = { id: string; email: string; hasPassword: boolean; profile: Profile & { username: string } };

export const PROFILE_COLUMNS = "id, username, display_name, bio, avatar_path, is_public, show_prices, created_at, look_bg, look_accent, look_font, look_effect";

/** Oturumu Supabase'e sorarak doğrular. Aynı istekte bir kez çalışır. */
export const getSession = cache(async () => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", data.user.id)
    .maybeSingle<Profile>();
  if (!profile) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    hasPassword: data.user.identities?.some((i) => i.provider === "email") ?? false,
    profile,
  };
});

/** Giriş yapmış ve kullanıcı adını seçmiş üyeyi döndürür; değilse ilgili sayfaya gönderir. */
export async function requireMember(from = "/"): Promise<Member> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(from)}`);
  if (!session.profile.username) redirect("/welcome");
  return { ...session, profile: { ...session.profile, username: session.profile.username } };
}

export { avatarUrl } from "./avatar";
