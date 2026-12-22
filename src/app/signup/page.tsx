import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth-forms";
import { AuthFrame } from "@/components/auth-frame";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export const generateMetadata = async () => ({ title: (await getI18n()).t("signup_title") });

export default async function Page() {
  if (await getSession()) redirect("/");
  return <AuthFrame><SignUpForm /></AuthFrame>;
}
