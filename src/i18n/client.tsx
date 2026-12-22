"use client";
import { createContext, use, type ReactNode } from "react";
import { translator, type Lang } from ".";

const LangContext = createContext<Lang>("en");
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => (
  <LangContext value={lang}>{children}</LangContext>
);
export function useI18n() {
  const lang = use(LangContext);
  return { lang, t: translator(lang) };
}
