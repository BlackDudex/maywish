import Image from "next/image";
import Link from "next/link";
import { Lineup } from "@/components/lineup";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";
import room from "@/photos/room-wall.webp";

export default async function Home() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()]);
  const mine = session && (session.profile.username ? `/${session.profile.username}` : "/welcome");
  return (
    <>
      <section className="hero">
        <h1>{t("home_title")}</h1>
        <div>
          <p>{t("home_text")}</p>
          <Link className="btn main" href={mine ?? "/signup"}>{t(mine ? "home_cta_member" : "home_cta")}</Link>
        </div>
        <Lineup />
      </section>
      <section className="how">
        <Image src={room} alt="" sizes="(max-width: 860px) 100vw, 50vw" placeholder="blur" />
        <div>
          <div><h2>{t("home_1_t")}</h2><p>{t("home_1")}</p></div>
          <div><h2>{t("home_2_t")}</h2><p>{t("home_2")}</p></div>
          <div><h2>{t("home_3_t")}</h2><p>{t("home_3")}</p></div>
        </div>
      </section>
    </>
  );
}
