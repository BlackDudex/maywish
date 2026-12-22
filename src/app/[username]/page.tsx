import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { AddItem } from "@/components/add-item";
import { Avatar } from "@/components/avatar";
import { CheckIcon, LockIcon } from "@/components/icons";
import { ItemActions } from "@/components/item-actions";
import { ListEditor, MoveItem } from "@/components/list-bar";
import { LookName } from "@/components/look-name";
import { ProductImage } from "@/components/product-image";
import { ShareButton } from "@/components/share-button";
import { money, shortDate } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { shopLink } from "@/lib/affiliate";
import { getSession, PROFILE_COLUMNS, type Profile } from "@/lib/auth";
import { lookFonts } from "@/lib/fonts";
import { listsOf, ownItems, publicItems, totals, type Item } from "@/lib/items";
import { supabaseServer } from "@/lib/supabase/server";
import armchair from "@/photos/armchair.webp";

/** Gizli profili veritabanı kuralı yalnızca sahibine gösterir. */
const getProfile = cache(async (raw: string) => {
  if (!/^\w{3,20}$/.test(raw)) notFound();
  if (raw !== raw.toLowerCase()) permanentRedirect(`/${raw.toLowerCase()}`);
  const { data, error } = await (await supabaseServer())
    .from("profiles").select(PROFILE_COLUMNS).eq("username", raw).maybeSingle<Profile & { username: string }>();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const p = await getProfile((await params).username);
  const title = `${p.display_name || p.username} (@${p.username})`;
  const description = p.bio || undefined;
  return {
    title, description,
    robots: p.is_public ? undefined : { index: false },
    openGraph: { type: "profile", title, description, url: `/${p.username}`, siteName: "Maywish" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ProfilePage({ params, searchParams }: PageProps<"/[username]">) {
  const [{ username }, { show, list }, { t, lang }, session] = await Promise.all([params, searchParams, getI18n(), getSession()]);
  const profile = await getProfile(username);
  const mine = session?.id === profile.id;
  const [everything, lists] = await Promise.all([mine ? ownItems(profile.id) : publicItems(profile.username), listsOf(profile.id)]);
  const current = lists.find((l) => l.id === list);
  const items = current ? everything.filter((i) => i.list_id === current.id) : everything;
  const isGot = (i: Item) => i.status === "got";
  const got = items.filter(isGot);
  const gotAll = everything.filter(isGot);
  const tab = show === "want" || show === "got" ? show : "all";
  const visible = tab === "all" ? items : items.filter((i) => i.status === tab);
  const prices = mine || profile.show_prices;
  const missing = everything.filter((i) => i.price === null).length;
  const name = profile.display_name || profile.username;

  const count = { all: items.length, want: items.length - got.length, got: got.length };

  const here = (tab: string, id = current?.id) => {
    const query = new URLSearchParams({ ...(id && { list: id }), ...(tab !== "all" && { show: tab }) }).toString();
    return `/${profile.username}${query && `?${query}`}`;
  };
  const links = new Map(visible.map((i) => [i.id, shopLink(i.url)]));

  const sum = (list: Item[]) => {
    const [first, ...rest] = totals(list);
    if (!first) return "—";
    return <>{money(first.value, first.currency, lang)}{rest.map((r) => <small key={r.currency}>+ {money(r.value, r.currency, lang)}</small>)}</>;
  };

  return (
    <div className={`profile look ${lookFonts}`} data-bg={profile.look_bg} data-accent={profile.look_accent} data-font={profile.look_font}>
      <aside>
        <section className="who">
          <Avatar path={profile.avatar_path} name={name} />
          <div>
            <h1><LookName name={name} effect={profile.look_effect} /></h1>
            <p className="muted">@{profile.username}</p>
            <p className="muted small">{t("member_since", { date: shortDate(profile.created_at, lang) })}</p>
            {profile.bio && <p className="bio">{profile.bio}</p>}
          </div>
          <div className="row">
            {mine && <Link className="btn" href="/settings">{t("edit_profile")}</Link>}
            {profile.is_public && <ShareButton path={`/${profile.username}`} />}
          </div>
        </section>
        {mine && !profile.is_public && <p className="note"><LockIcon />{t("private_badge")}</p>}
        {everything.length > 0 && <dl className="stats">
          {prices && <div><dt>{t("total")}</dt><dd>{sum(everything)}</dd></div>}
          {prices && <div><dt>{t("achieved")}</dt><dd>{sum(gotAll)}</dd></div>}
          <div><dt>{t("goals")}</dt><dd>{gotAll.length} / {everything.length}</dd></div>
        </dl>}
        {mine && (!profile.show_prices || missing > 0) && (
          <p className="muted small">
            {!profile.show_prices && t("prices_hidden_note")} {missing > 0 && t("missing_prices", { n: missing })}
          </p>
        )}
        {(mine || lists.length > 0) && (
          <nav className="lists" aria-labelledby="lists">
            <h2 id="lists">{t("lists")}</h2>
            {lists.length > 0 && (
              <ul>
                <li><Link scroll={false} href={`/${profile.username}`} aria-current={current ? undefined : "true"}><span>{t("list_all")}</span><span>{everything.length}</span></Link></li>
                {lists.map((l) => (
                  <li key={l.id}>
                    <Link scroll={false} href={here("all", l.id)} aria-current={l === current ? "true" : undefined}>
                      <span>{l.name}</span>{!l.is_public && <><LockIcon /><span className="hidden">{t("list_private")}</span></>}
                      <span>{everything.filter((i) => i.list_id === l.id).length}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {mine && <ListEditor username={profile.username} />}
          </nav>
        )}
        {!session && <Link className="btn main" href="/signup">{t("make_yours")}</Link>}
      </aside>
      <div className="wall">
        {mine && <AddItem lists={lists} listId={current?.id ?? null} />}
        {current && (
          <div className="list-head">
            <h2>{current.name}</h2>
            {mine && <ListEditor key={current.id} list={current} username={profile.username} />}
          </div>
        )}
        {items.length > 0 && (
          <nav className="tabs" aria-label={t("item_menu")}>
            {(["all", "want", "got"] as const).map((k) => (
              <Link key={k} scroll={false} href={here(k)} aria-current={tab === k ? "page" : undefined}>
                {t(`tab_${k}`)} <span>{count[k]}</span>
              </Link>
            ))}
          </nav>
        )}
        {visible.length ? (
          <ul className="grid">
            {visible.map((i) => (
              <li key={i.id} className={mine ? "item own" : "item"}>
                <div className="shot">
                  <ProductImage src={i.image_url} shop={i.shop} />
                  {mine && <ItemActions id={i.id} got={i.status === "got"} />}
                </div>
                <h3><a href={links.get(i.id)!.href} target="_blank" rel={`noopener noreferrer nofollow ${links.get(i.id)!.ad ? "sponsored" : "ugc"}`}>{i.name}</a></h3>
                <p className="muted small">{i.shop}{links.get(i.id)!.ad && <> · {t("ad_link")}</>}</p>
                {prices && (i.price !== null && i.currency ? (
                  <p className="price" title={i.price_checked_at ? t("price_on", { date: shortDate(i.price_checked_at, lang) }) : undefined}>{money(i.price, i.currency, lang)}</p>
                ) : <p className="muted">{t("no_price")}</p>)}
                {prices && i.price !== null && i.price_source === "browser" && <p className="muted small">{t("from_browser")}</p>}
                {i.got_at && <p className="got"><CheckIcon />{t("got_on", { date: shortDate(i.got_at, lang) })}</p>}
                {i.product_id && <p className="muted who-else"><Link href={`/items/${i.product_id}`}>{t("who_else")}</Link></p>}
                {mine && <MoveItem id={i.id} listId={i.list_id} lists={lists} />}
              </li>
            ))}
          </ul>
        ) : items.length ? <p className="muted">{t("empty_filter")}</p> : (
          <div className="empty">
            <Image src={armchair} alt="" sizes="260px" />
            <p>{t(current ? "empty_list" : mine ? "empty_own" : "empty_visitor")}</p>
          </div>
        )}
        {[...links.values()].some((l) => l.ad) && <p className="muted small">{t("ad_note")}</p>}
      </div>
    </div>
  );
}
