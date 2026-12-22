"use client";
import { TagMark } from "@/components/icons";
import { useI18n } from "@/i18n/client";

export default function ErrorPage() {
  const { t } = useI18n();
  return (
    <div className="auth lone">
      <TagMark />
      <h1>{t("error_title")}</h1>
      <button className="btn main" onClick={() => location.reload()}>{t("retry")}</button>
    </div>
  );
}
