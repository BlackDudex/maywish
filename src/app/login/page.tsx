import { redirect } from "next/navigation";
import { LogInForm } from "@/components/auth-forms";
import { AuthFrame } from "@/components/auth-frame";
import type { Key } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";
import { safeNext } from "@/lib/validation";

export const generateMetadata = async () => ({ title: (await getI18n()).t("login_title") });
const NOTICES: Record<string, Key> = { verify: "msg_verify", oauth: "msg_oauth", deleted: "msg_deleted" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  const { next, m } = await searchParams;
  if (await getSession()) redirect(safeNext(next));
  const { t } = await getI18n();
  const notice = typeof m === "string" && Object.hasOwn(NOTICES, m) ? t(NOTICES[m]) : undefined;
  return <AuthFrame><LogInForm next={safeNext(next)} notice={notice} /></AuthFrame>;
}
