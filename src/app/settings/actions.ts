"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { fieldErrors, text, type FormState } from "@/lib/form";
import { LOOK } from "@/lib/look";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { bio, displayName, username } from "@/lib/validation";

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const member = await requireMember("/settings");
  const values = { username: text(form, "username"), display_name: text(form, "display_name"), bio: text(form, "bio") };
  const parsed = z.object({ username, display_name: displayName, bio }).safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { error } = await (await supabaseServer()).from("profiles").update(parsed.data).eq("id", member.id);
  if (error) return error.code === "23505" ? { errors: { username: "err_username_taken" }, values } : { message: "err_generic", values };
  refresh();
  return { ok: true, message: "msg_saved", values: parsed.data };
}

export async function savePrivacy(_: FormState, form: FormData): Promise<FormState> {
  const member = await requireMember("/settings");
  const { error } = await (await supabaseServer())
    .from("profiles")
    .update({ is_public: form.has("is_public"), show_prices: form.has("show_prices") })
    .eq("id", member.id);
  if (error) return { message: "err_generic" };
  refresh();
  return { ok: true, message: "msg_saved" };
}

const look = z.object({
  look_bg: z.enum(LOOK.look_bg), look_accent: z.enum(LOOK.look_accent), look_font: z.enum(LOOK.look_font), look_effect: z.enum(LOOK.look_effect),
});

export async function saveLook(_: FormState, form: FormData): Promise<FormState> {
  const member = await requireMember("/settings");
  const parsed = look.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { message: "err_generic" };
  const { error } = await (await supabaseServer()).from("profiles").update(parsed.data).eq("id", member.id);
  if (error) return { message: "err_generic" };
  refresh();
  return { ok: true, message: "msg_saved" };
}

/** Dosyayı tarayıcı yükler, burada yalnızca profile bağlanır ve eskisi silinir. */
export async function saveAvatar(path: string | null): Promise<FormState> {
  const member = await requireMember("/settings");
  if (path !== null && !(typeof path === "string" && /^[\w-]+\/[\w-]+\.(webp|jpg|png)$/.test(path) && path.startsWith(`${member.id}/`)))
    return { message: "err_photo" };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", member.id);
  if (error) return { message: "err_photo" };
  const { data: files } = await supabase.storage.from("avatars").list(member.id);
  const old = (files ?? []).map((f) => `${member.id}/${f.name}`).filter((p) => p !== path);
  if (old.length) await supabase.storage.from("avatars").remove(old);
  refresh();
  return { ok: true };
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const member = await requireMember("/settings");
  if (text(form, "confirm").trim().toLowerCase() !== member.profile.username) return { errors: { confirm: "err_confirm" } };
  const admin = supabaseAdmin();
  const { data: files } = await admin.storage.from("avatars").list(member.id);
  if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${member.id}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(member.id);
  if (error) return { message: "err_generic" };
  await (await supabaseServer()).auth.signOut({ scope: "local" });
  redirect("/login?m=deleted");
}
