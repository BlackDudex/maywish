import { redirect } from "next/navigation";
import { UsernameForm } from "@/components/auth-forms";
import { AuthFrame } from "@/components/auth-frame";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export const generateMetadata = async () => ({ title: (await getI18n()).t("welcome_title") });

export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.profile.username) redirect(`/${session.profile.username}`);
  const { t } = await getI18n();
  return <AuthFrame><div className="auth"><h1>{t("welcome_title")}</h1><p className="muted">{t("welcome_text")}</p><UsernameForm /></div></AuthFrame>;
}
