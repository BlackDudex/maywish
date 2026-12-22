import { en } from "./en";
import { tr, type Dict, type Key } from "./tr";

export type Lang = "tr" | "en";
export type { Dict, Key };
export const dicts: Record<Lang, Dict> = { tr, en };
export const isLang = (v: unknown): v is Lang => v === "tr" || v === "en";

export type Translate = (key: Key, vars?: Record<string, string | number>) => string;
export const translator =
  (lang: Lang): Translate =>
  (key, vars) =>
    dicts[lang][key].replace(/\{(\w+)\}/g, (all, name: string) => String(vars?.[name] ?? all));

export function money(value: number, currency: string, lang: Lang) {
  return new Intl.NumberFormat(lang, { style: "currency", currency, minimumFractionDigits: value % 1 ? 2 : 0 }).format(value);
}
export function shortDate(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));
}
