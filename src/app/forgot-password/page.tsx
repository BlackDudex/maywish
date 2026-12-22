import { ForgotForm } from "@/components/auth-forms";
import { AuthFrame } from "@/components/auth-frame";
import { getI18n } from "@/i18n/server";

export const generateMetadata = async () => ({ title: (await getI18n()).t("forgot_title") });

export default async function Page({ searchParams }: PageProps<"/forgot-password">) {
  return <AuthFrame><ForgotForm expired={(await searchParams).m === "expired"} /></AuthFrame>;
}
