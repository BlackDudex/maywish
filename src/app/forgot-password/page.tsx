import { ForgotForm } from "@/components/auth-forms";
import { getI18n } from "@/i18n/server";

export const generateMetadata = async () => ({ title: (await getI18n()).t("forgot_title") });

export default async function Page({ searchParams }: PageProps<"/forgot-password">) {
  return <ForgotForm expired={(await searchParams).m === "expired"} />;
}
