import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { AddItem } from "@/components/add-item";
import { Avatar } from "@/components/avatar";
import { CheckIcon, LockIcon } from "@/components/icons";
import { ItemActions } from "@/components/item-actions";
import { ProductImage } from "@/components/product-image";
import { money, shortDate } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { avatarUrl, getSession, PROFILE_COLUMNS, type Profile } from "@/lib/auth";
import { ownItems, publicItems, totals, type Item } from "@/lib/items";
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
  const image = avatarUrl(p.avatar_path);
  const title = `${p.display_name || p.username} (@${p.username})`;
  const description = p.bio || undefined;
  return {
    title, description,
    robots: p.is_public ? undefined : { index: false },
    openGraph: { type: "profile", title, description, url: `/${p.username}`, siteName: "Maywish", images: image ? [image] : undefined },
  };
}

export default async function ProfilePage({ params, searchParams }: PageProps<"/[username]">) {
  const [{ username }, { show }, { t, lang }, session] = await Promise.all([params, searchParams, getI18n(), getSession()]);
  const profile = await getProfile(username);
  const mine = session?.id === profile.id;
  const items = mine ? await ownItems(profile.id) : await publicItems(profile.username);
  const got = items.filter((i) => i.status === "got");
  const tab = show === "want" || show === "got" ? show : "all";
  const visible = tab === "all" ? items : items.filter((i) => i.status === tab);
  const prices = mine || profile.show_prices;
  const missing = items.filter((i) => i.price === null).length;
  const name = profile.display_name || profile.username;

  const count = { all: items.length, want: items.length - got.length, got: got.length };

  const sum = (list: Item[]) => {
    const [first, ...rest] = totals(list);
    if (!first) return "—";
    return <>{money(first.value, first.currency, lang)}{rest.map((r) => <small key={r.currency}>+ {money(r.value, r.currency, lang)}</small>)}</>;
  };

  return (
    <div className="profile">
      <aside>
        <section className="who">
          <Avatar path={profile.avatar_path} name={name} />
          <div>
            <h1>{name}</h1>
            <p className="muted">@{profile.username}</p>
            <p className="muted small">{t("member_since", { date: shortDate(profile.created_at, lang) })}</p>
            {profile.bio && <p className="bio">{profile.bio}</p>}
          </div>
          {mine && <Link className="btn" href="/settings">{t("edit_profile")}</Link>}
        </section>
        {mine && !profile.is_public && <p className="note"><LockIcon />{t("private_badge")}</p>}
        {items.length > 0 && <dl className="stats">
          {prices && <div><dt>{t("total")}</dt><dd>{sum(items)}</dd></div>}
          {prices && <div><dt>{t("achieved")}</dt><dd>{sum(got)}</dd></div>}
          <div><dt>{t("goals")}</dt><dd>{got.length} / {items.length}</dd></div>
        </dl>}
        {mine && (!profile.show_prices || missing > 0) && (
          <p className="muted small">
            {!profile.show_prices && t("prices_hidden_note")} {missing > 0 && t("missing_prices", { n: missing })}
          </p>
        )}
      </aside>
      <div className="wall">
        {mine && <AddItem />}
        {items.length > 0 && (
          <nav className="tabs" aria-label={t("item_menu")}>
            {(["all", "want", "got"] as const).map((k) => (
              <Link key={k} scroll={false} href={k === "all" ? `/${profile.username}` : `/${profile.username}?show=${k}`} aria-current={tab === k ? "page" : undefined}>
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
                <h3><a href={i.url} target="_blank" rel="noopener noreferrer nofollow ugc">{i.name}</a></h3>
                <p className="muted small">{i.shop}</p>
                {prices && (i.price !== null && i.currency ? (
                  <p className="price" title={i.price_checked_at ? t("price_on", { date: shortDate(i.price_checked_at, lang) }) : undefined}>{money(i.price, i.currency, lang)}</p>
                ) : <p className="muted">{t("no_price")}</p>)}
                {prices && i.price !== null && i.price_source === "browser" && <p className="muted small">{t("from_browser")}</p>}
                {i.got_at && <p className="got"><CheckIcon />{t("got_on", { date: shortDate(i.got_at, lang) })}</p>}
              </li>
            ))}
          </ul>
        ) : items.length ? <p className="muted">{t("empty_filter")}</p> : (
          <div className="empty">
            <Image src={armchair} alt="" sizes="260px" />
            <p>{t(mine ? "empty_own" : "empty_visitor")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
