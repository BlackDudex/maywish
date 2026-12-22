import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { AddProduct } from "@/components/add-product";
import { Avatar } from "@/components/avatar";
import { ProductImage } from "@/components/product-image";
import { money, shortDate } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { shopLink } from "@/lib/affiliate";
import { getSession } from "@/lib/auth";
import type { Item } from "@/lib/items";
import { supabaseServer } from "@/lib/supabase/server";

type Product = Pick<Item, "id" | "url" | "shop" | "name" | "image_url" | "price" | "currency" | "price_checked_at">;
type Person = { username: string; display_name: string; avatar_path: string | null; status: Item["status"] };

const getProduct = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await (await supabaseServer()).rpc("product_page", { product: id }).maybeSingle<Product>();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/items/[id]">): Promise<Metadata> {
  const p = await getProduct((await params).id);
  return { title: p.name, openGraph: { title: p.name, siteName: "Maywish", images: p.image_url ? [p.image_url] : undefined } };
}

export default async function Page({ params }: PageProps<"/items/[id]">) {
  const [{ id }, { t, lang }, session, supabase] = await Promise.all([params, getI18n(), getSession(), supabaseServer()]);
  const product = await getProduct(id);
  const [{ data, error }, own] = await Promise.all([
    supabase.rpc("product_people", { product: id }),
    session ? supabase.from("items").select("id").eq("user_id", session.id).eq("product_id", id).limit(1) : null,
  ]);
  if (error) throw new Error(error.message);
  const people = data as Person[];
  const got = people.filter((p) => p.status === "got").length;
  const link = shopLink(product.url);
  return (
    <div className="product">
      <div className="shot"><ProductImage src={product.image_url} shop={product.shop} /></div>
      <div className="stack">
        <div>
          <h1>{product.name}</h1>
          <p className="muted">{product.shop}</p>
        </div>
        {product.price !== null && product.currency
          ? <div><p className="price">{money(product.price, product.currency, lang)}</p>{product.price_checked_at && <p className="muted small">{t("price_on", { date: shortDate(product.price_checked_at, lang) })}</p>}</div>
          : <p className="muted">{t("no_price")}</p>}
        <div className="row">
          {own?.data?.length ? <p>{t("prod_have")}</p> : session?.profile.username ? <AddProduct id={product.id} /> : <Link className="btn main" href={`/login?next=/items/${product.id}`}>{t("add_save")}</Link>}
          <a className="btn" href={link.href} target="_blank" rel={`noopener noreferrer nofollow ${link.ad ? "sponsored" : "ugc"}`}>{t("prod_shop")}</a>
        </div>
        {link.ad && <p className="muted small">{t("ad_link")}. {t("ad_note")}</p>}
        <section className="stack">
          <h2>{t("prod_people")}</h2>
          {people.length ? (
            <>
              <p className="muted">{[people.length - got && t("prod_want", { n: people.length - got }), got && t("prod_got", { n: got })].filter(Boolean).join(", ")}</p>
              <ul className="people">
                {people.slice(0, 24).map((p) => (
                  <li key={p.username}><Link href={`/${p.username}`}><Avatar path={p.avatar_path} name={p.display_name || p.username} /><span>{p.display_name || p.username}</span><span className="muted small">{t(`tab_${p.status}`)}</span></Link></li>
                ))}
              </ul>
            </>
          ) : <p className="muted">{t("prod_none")}</p>}
        </section>
      </div>
    </div>
  );
}
