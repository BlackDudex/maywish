import Link from "next/link";
import { CheckIcon, LinkIcon } from "@/components/icons";
import { Shelf } from "@/components/shelf";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export default async function Home() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()]);
  const mine = session && (session.profile.username ? `/${session.profile.username}` : "/welcome");
  return (
    <>
      <section className="hero">
        <div>
          <h1>{t("home_title")}</h1>
          <p>{t("home_text")}</p>
          <Link className="btn main big" href={mine ?? "/signup"}>{t(mine ? "home_cta_member" : "home_cta")}</Link>
        </div>
        <Shelf />
      </section>
      <section className="three">
        <div>
          <div className="demo" aria-hidden><span className="demo-link"><LinkIcon />{t("add_placeholder").replace("https://", "")}</span></div>
          <h2>{t("home_1_t")}</h2><p>{t("home_1")}</p>
        </div>
        <div>
          <div className="demo" aria-hidden><span className="stamp"><CheckIcon />{t("badge_got")}</span></div>
          <h2>{t("home_2_t")}</h2><p>{t("home_2")}</p>
        </div>
        <div>
          <div className="demo" aria-hidden><span className="switch on" /><span className="switch" /></div>
          <h2>{t("home_3_t")}</h2><p>{t("home_3")}</p>
        </div>
      </section>
    </>
  );
}
