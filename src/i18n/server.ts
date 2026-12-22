import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isLang, translator, type Lang } from ".";

/** Seçilen dil; yoksa tarayıcının dili Türkçe ise Türkçe, değilse İngilizce. */
export const getLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get("lang")?.value;
  if (isLang(chosen)) return chosen;
  return /^tr\b/i.test((await headers()).get("accept-language") ?? "") ? "tr" : "en";
});
export async function getI18n() {
  const lang = await getLang();
  return { lang, t: translator(lang) };
}
