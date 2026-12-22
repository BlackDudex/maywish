import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <AuthFrame><div className="auth">
      <h1>{t("not_found_title")}</h1>
      <p className="muted">{t("not_found")}</p>
      <Link className="btn main" href="/">{t("home_link")}</Link>
    </div></AuthFrame>
  );
}
