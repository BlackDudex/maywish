import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export default async function Home() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()]);
  const mine = session && (session.profile.username ? `/${session.profile.username}` : "/welcome");
  return (
    <>
      <section className="hero">
        <h1>{t("home_title")}</h1>
        <p>{t("home_text")}</p>
        <Link className="btn main" href={mine ?? "/signup"}>{t(mine ? "home_cta_member" : "home_cta")}</Link>
      </section>
      <section className="three">
        <div><h2>{t("home_1_t")}</h2><p>{t("home_1")}</p></div>
        <div><h2>{t("home_2_t")}</h2><p>{t("home_2")}</p></div>
        <div><h2>{t("home_3_t")}</h2><p>{t("home_3")}</p></div>
      </section>
    </>
  );
}
