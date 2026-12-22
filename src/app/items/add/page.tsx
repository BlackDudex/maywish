import { BrowserButton } from "@/components/browser-button";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export const generateMetadata = async () => ({ title: (await getI18n()).t("btn_title"), robots: { index: false } });

export default async function Page() {
  const session = await getSession();
  return <div className="settings"><BrowserButton username={session?.profile.username ?? null} /></div>;
}
