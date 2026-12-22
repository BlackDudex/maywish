import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/auth-forms";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export const generateMetadata = async () => ({ title: (await getI18n()).t("reset_title") });

export default async function Page() {
  if (!(await getSession())) redirect("/forgot-password?m=expired");
  const { t } = await getI18n();
  return <div className="auth"><h1>{t("reset_title")}</h1><PasswordForm /></div>;
}
