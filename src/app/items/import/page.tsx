import { FileImport, SteamImport } from "@/components/import-forms";
import { getI18n } from "@/i18n/server";
import { requireMember } from "@/lib/auth";
import { listsOf } from "@/lib/items";

export const generateMetadata = async () => ({ title: (await getI18n()).t("imp_title"), robots: { index: false } });
/** 200 oyunluk aktarım varsayılan süreyi aşabilir. */
export const maxDuration = 60;

export default async function Page() {
  const member = await requireMember("/items/import");
  const [{ t }, lists] = await Promise.all([getI18n(), listsOf(member.id)]);
  const props = { lists, username: member.profile.username };
  return (
    <div className="settings">
      <div className="lead"><h1>{t("imp_title")}</h1><p className="muted">{t("imp_text")}</p></div>
      <section><h2>{t("imp_steam")}</h2><SteamImport {...props} /></section>
      <section><h2>{t("imp_file")}</h2><FileImport {...props} /></section>
    </div>
  );
}
