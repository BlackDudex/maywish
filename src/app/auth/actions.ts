"use server";
import type { AuthError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLang, type Key } from "@/i18n";
import { getSession } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { fieldErrors, text, type FormState } from "@/lib/form";
import { supabaseServer } from "@/lib/supabase/server";
import { email, password, safeNext, username } from "@/lib/validation";

function authMessage(error: AuthError): Key {
  switch (error.code) {
    case "invalid_credentials": return "err_login";
    case "email_not_confirmed": return "err_unconfirmed";
    case "weak_password": return "err_password_weak";
    case "same_password": return "err_password_same";
    case "email_address_invalid": return "err_email";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit": return "err_rate";
    default:
      console.error("auth error", error.code, error.status);
      return "err_generic";
  }
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const values = { username: text(form, "username"), email: text(form, "email") };
  const parsed = z.object({ username, email, password }).safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const supabase = await supabaseServer();
  const { data: free, error: checkError } = await supabase.rpc("username_available", { candidate: parsed.data.username });
  if (checkError) return { message: "err_generic", values };
  if (!free) return { errors: { username: "err_username_taken" }, values };
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { username: parsed.data.username }, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  // Kayıtlı bir adreste de aynı ekran görünür; böylece kimin üye olduğu anlaşılmaz.
  if (error && error.code !== "user_already_exists") return { message: authMessage(error), values };
  if (data.session) redirect(`/${parsed.data.username}`);
  return { ok: true, values: { email: parsed.data.email } };
}

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = z.object({ email, password: z.string().min(1, "err_login") }).safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { message: authMessage(error), values };
  const next = safeNext(text(form, "next"));
  if (next !== "/") redirect(next);
  const session = await getSession();
  redirect(session?.profile.username ? `/${session.profile.username}` : "/welcome");
}

export async function logInWith(form: FormData) {
  const provider = z.enum(["google", "discord"]).parse(form.get("provider"));
  const next = safeNext(text(form, "next"));
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  redirect(error ? "/login?m=oauth" : data.url);
}

export async function logOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = z.object({ email }).safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error) return { message: authMessage(error), values };
  return { ok: true, message: "forgot_sent" };
}

export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ password }).safeParse({ password: text(form, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return error.name === "AuthSessionMissingError" ? { message: "reset_expired" } : { message: authMessage(error) };
  // Parola değişince diğer cihazlardaki oturumlar kapanır.
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true, message: "msg_password" };
}

export async function chooseUsername(_: FormState, form: FormData): Promise<FormState> {
  const values = { username: text(form, "username") };
  const parsed = z.object({ username }).safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const session = await getSession();
  if (!session) redirect("/login");
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({ username: parsed.data.username, ...(session.profile.display_name ? {} : { display_name: parsed.data.username }) })
    .eq("id", session.id);
  if (error) return error.code === "23505" || error.code === "23514" ? { errors: { username: "err_username_taken" }, values } : { message: "err_generic", values };
  redirect(`/${parsed.data.username}`);
}

export async function setLang(form: FormData) {
  const lang = form.get("lang");
  if (isLang(lang)) (await cookies()).set("lang", lang, { maxAge: 31536000, path: "/", sameSite: "lax" });
}
