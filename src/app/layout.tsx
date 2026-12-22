import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { GearIcon, LogOutIcon } from "@/components/icons";
import { LangProvider } from "@/i18n/client";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { logOut, setLang } from "./auth/actions";
import "./globals.css";
import "./look.css";

const grotesk = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { metadataBase: new URL(siteUrl()), title: { default: "Maywish", template: "%s · Maywish" }, description: t("site_desc") };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [{ lang, t }, session] = await Promise.all([getI18n(), getSession()]);
  return (
    <html lang={lang} className={grotesk.variable}>
      <body>
        <header className="top">
          <div>
            <Link className="brand" href="/">Maywish</Link>
            <nav>
              {session ? (
                <>
                  <Link href={session.profile.username ? `/${session.profile.username}` : "/welcome"}><Avatar path={session.profile.avatar_path} name={session.profile.display_name || session.profile.username || "?"} /><span>{t("nav_profile")}</span></Link>
                  {session.profile.username && <Link href="/settings"><GearIcon /><span>{t("nav_settings")}</span></Link>}
                  <form action={logOut}><button><LogOutIcon /><span>{t("nav_logout")}</span></button></form>
                </>
              ) : (
                <>
                  <Link href="/login">{t("nav_login")}</Link>
                  <Link className="btn main" href="/signup">{t("nav_signup")}</Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <LangProvider lang={lang}>
          <main>{children}</main>
        </LangProvider>
        <footer className="foot">
          <div>
            <p><span className="brand">Maywish</span><small>{t("photo_credit")}: <a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html">Amazon Berkeley Objects</a>, © Amazon.com, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small></p>
            <form action={setLang} aria-label={t("language")}>
              <button name="lang" value="tr" lang="tr" aria-pressed={lang === "tr"}>Türkçe</button>
              <button name="lang" value="en" lang="en" aria-pressed={lang === "en"}>English</button>
            </form>
          </div>
        </footer>
      </body>
    </html>
  );
}
