"use client";
import { AuthFrame } from "@/components/auth-frame";
import { useI18n } from "@/i18n/client";

export default function ErrorPage() {
  const { t } = useI18n();
  return (
    <AuthFrame><div className="auth">
      <h1>{t("error_title")}</h1>
      <button className="btn main" onClick={() => location.reload()}>{t("retry")}</button>
    </div></AuthFrame>
  );
}
