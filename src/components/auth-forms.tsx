"use client";
import Link from "next/link";
import { useActionState } from "react";
import { chooseUsername, logIn, logInWith, requestReset, setPassword, signUp } from "@/app/auth/actions";
import { useI18n } from "@/i18n/client";
import { oauthProviders } from "@/lib/env";
import { Field, Message, Submit } from "./form";

function OAuth({ next = "/" }: { next?: string }) {
  const { t } = useI18n();
  if (!oauthProviders.length) return null;
  return (
    <>
      <div className="stack" style={{ gap: 10 }}>
        {oauthProviders.map((p) => (
          <form key={p} action={logInWith}>
            <input type="hidden" name="provider" value={p} />
            <input type="hidden" name="next" value={next} />
            <Submit className="btn">{t(p === "google" ? "with_google" : "with_discord")}</Submit>
          </form>
        ))}
      </div>
      <div className="or">{t("or")}</div>
    </>
  );
}

const usernameProps = { required: true, minLength: 3, maxLength: 20, autoCapitalize: "none", spellCheck: false } as const;

export function SignUpForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(signUp, {});
  if (state.ok)
    return (
      <div className="auth" role="status">
        <h1>{t("check_mail_title")}</h1>
        <p>{t("check_mail", { email: state.values?.email ?? "" })}</p>
        <Link href="/login">{t("back_login")}</Link>
      </div>
    );
  return (
    <div className="auth">
      <h1>{t("signup_title")}</h1>
      <OAuth />
      <form action={action}>
        <Message state={state} />
        <Field name="username" label={t("username")} hint={t("username_hint")} state={state} autoComplete="username" {...usernameProps} />
        <Field name="email" type="email" label={t("email")} state={state} autoComplete="email" required />
        <Field name="password" type="password" label={t("password")} hint={t("password_hint")} state={state} autoComplete="new-password" minLength={8} maxLength={72} required />
        <Submit>{t("signup_title")}</Submit>
      </form>
      <p className="muted">{t("signup_have")} <Link href="/login">{t("nav_login")}</Link></p>
    </div>
  );
}

export function LogInForm({ next, notice }: { next: string; notice?: string }) {
  const { t } = useI18n();
  const [state, action] = useActionState(logIn, {});
  return (
    <div className="auth">
      <h1>{t("login_title")}</h1>
      {notice && !state.message && <p className="note" role="status">{notice}</p>}
      <OAuth next={next} />
      <form action={action}>
        <Message state={state} />
        <input type="hidden" name="next" value={next} />
        <Field name="email" type="email" label={t("email")} state={state} autoComplete="email" required />
        <Field name="password" type="password" label={t("password")} state={state} autoComplete="current-password" required />
        <Submit>{t("login_title")}</Submit>
      </form>
      <p className="muted"><Link href="/forgot-password">{t("forgot")}</Link></p>
      <p className="muted">{t("login_none")} <Link href="/signup">{t("nav_signup")}</Link></p>
    </div>
  );
}

export function ForgotForm({ expired }: { expired: boolean }) {
  const { t } = useI18n();
  const [state, action] = useActionState(requestReset, {});
  return (
    <div className="auth">
      <h1>{t("forgot_title")}</h1>
      {expired && !state.message && <p className="note bad">{t("reset_expired")}</p>}
      <Message state={state} />
      {!state.ok && (
        <form action={action}>
          <p className="muted">{t("forgot_text")}</p>
          <Field name="email" type="email" label={t("email")} state={state} autoComplete="email" required />
          <Submit>{t("forgot_send")}</Submit>
        </form>
      )}
      <p className="muted"><Link href="/login">{t("back_login")}</Link></p>
    </div>
  );
}

export function PasswordForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(setPassword, {});
  return (
    <form action={action}>
      <Message state={state} />
      <Field name="password" type="password" label={t("new_password")} hint={t("password_hint")} state={state} autoComplete="new-password" minLength={8} maxLength={72} required />
      <Submit>{t("save_password")}</Submit>
    </form>
  );
}

export function UsernameForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(chooseUsername, {});
  return (
    <form action={action}>
      <Message state={state} />
      <Field name="username" label={t("username")} hint={t("username_hint")} state={state} autoComplete="username" {...usernameProps} />
      <Submit>{t("continue")}</Submit>
    </form>
  );
}
