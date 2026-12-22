import { BrowserButton } from "@/components/browser-button";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";
import { listsOf } from "@/lib/items";

export const generateMetadata = async () => ({ title: (await getI18n()).t("btn_title"), robots: { index: false } });

export default async function Page() {
  const session = await getSession();
  const lists = session ? await listsOf(session.id) : [];
  return <div className="settings"><BrowserButton username={session?.profile.username ?? null} lists={lists} /></div>;
}
