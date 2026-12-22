import Link from "next/link";
import { TagMark } from "@/components/icons";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="auth lone">
      <TagMark />
      <h1>{t("not_found_title")}</h1>
      <p className="muted">{t("not_found")}</p>
      <Link className="btn main" href="/">{t("home_link")}</Link>
    </div>
  );
}
