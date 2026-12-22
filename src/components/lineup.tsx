import Image, { type StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import { money, type Key } from "@/i18n";
import { getI18n } from "@/i18n/server";
import armchair from "@/photos/armchair.webp";
import chair from "@/photos/chair.webp";
import headphones from "@/photos/headphones.webp";
import lamp from "@/photos/lamp.webp";
import shoe from "@/photos/shoe.webp";
import suitcase from "@/photos/suitcase.webp";

/** height: en uzun ürüne göre yükseklik (0-1). */
const goods: { photo: StaticImageData; name: Key; height: number; price: { tr: number; en: number }; got?: boolean }[] = [
  { photo: armchair, name: "sample_armchair", height: 0.92, price: { tr: 18900, en: 540 } },
  { photo: lamp, name: "sample_lamp", height: 0.86, price: { tr: 2450, en: 75 }, got: true },
  { photo: suitcase, name: "sample_suitcase", height: 0.8, price: { tr: 3790, en: 110 } },
  { photo: chair, name: "sample_chair", height: 1, price: { tr: 7600, en: 220 } },
  { photo: shoe, name: "sample_shoe", height: 0.36, price: { tr: 2190, en: 65 }, got: true },
  { photo: headphones, name: "sample_headphones", height: 0.56, price: { tr: 1650, en: 49 } },
];

/** Ana sayfadaki örnek liste: yan yana duran gerçek ürün fotoğrafları. */
export async function Lineup() {
  const { t, lang } = await getI18n();
  const price = (value: number) => money(value, lang === "tr" ? "TRY" : "USD", lang);
  return (
    <figure className="lineup">
      <div className="goods" tabIndex={0} role="group" aria-label={t("sample_list")}>
        {goods.map(({ photo, name, height, price: p, got }) => (
          <div key={name} style={{ "--h": height, "--r": photo.width / photo.height } as CSSProperties}>
            <Image src={photo} alt="" loading="eager" sizes="(max-width: 900px) 260px, 340px" />
            <p><b>{t(name)}</b>{got ? <span><s>{price(p[lang])}</s> {t("sample_got")}</span> : <span>{price(p[lang])}</span>}</p>
          </div>
        ))}
      </div>
      <figcaption>{t("sample_list")}, {t("sample_total", { total: price(goods.reduce((sum, g) => sum + g.price[lang], 0)) })}</figcaption>
    </figure>
  );
}
