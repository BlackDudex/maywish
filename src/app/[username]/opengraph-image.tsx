import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { money } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { avatarUrl, PROFILE_COLUMNS, type Profile } from "@/lib/auth";
import { totals, type Item } from "@/lib/items";
import { fetchImage } from "@/lib/link/fetch";
import { allowPrivate } from "@/lib/link/preview";
import type { Look } from "@/lib/look";
import { supabaseVisitor } from "@/lib/supabase/server";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Maywish";

// src/app/look.css ile aynı renkler: zemin, yazı, vurgu.
const PAPER: Record<Look["look_bg"], string> = { none: "#ebebe8", sand: "#f1e8d9", ice: "#e1ebf1", sage: "#dfe8da", rose: "#f5e3e1", night: "#11172a", forest: "#10231c", wine: "#2b1119" };
const ACCENT: Record<Look["look_accent"], [light: string, dark: string]> = {
  green: ["#1b4d3e", "#8fd6bd"], blue: ["#1d4f91", "#9cc4f5"], purple: ["#5b3a8c", "#cdb4f3"], red: ["#a1262f", "#ffaaa5"], orange: ["#9c4a10", "#ffba85"], pink: ["#a02c6b", "#ffaed6"],
};

const font = (name: string) => readFile(join(process.cwd(), "src/fonts", `hanken-${name}.woff`));
const photo = (url: string) => fetchImage(url, { allowPrivate }).catch(() => null);

/** Linkin önizleme kartı. Ziyaretçi yetkisiyle okunur; gizli profil, liste ve fiyat karta girmez. */
export default async function Card({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const db = supabaseVisitor();
  const { data: profile } = await db.from("profiles").select(PROFILE_COLUMNS).eq("username", username.toLowerCase()).maybeSingle<Profile & { username: string }>();
  if (!profile) notFound();
  const { data } = await db.rpc("public_items", { profile_username: profile.username });
  const items = (data ?? []) as Item[];
  const { t, lang } = await getI18n();
  const avatar = avatarUrl(profile.avatar_path);
  const [latin500, latin700, ext500, ext700, face, ...found] = await Promise.all([
    font("latin-500"), font("latin-700"), font("latin-ext-500"), font("latin-ext-700"),
    avatar && photo(avatar),
    // Bazı mağazaların fotoğrafı açılmaz veya WebP'dir; dördünü bulmak için sekizi denenir.
    ...items.flatMap((i) => i.image_url ?? []).slice(0, 8).map(photo),
  ]);
  const photos = found.filter((p) => p !== null).slice(0, 4);
  const dark = ["night", "forest", "wine"].includes(profile.look_bg);
  const ink = dark ? "#f0f0ec" : "#161716";
  const soft = dark ? "#b9bcb6" : "#50534f";
  const accent = ACCENT[profile.look_accent][dark ? 1 : 0];
  const name = profile.display_name || profile.username;
  const [first, ...rest] = totals(items);
  const got = items.filter((i) => i.status === "got").length;
  const tile = photos.length > 1 ? 244 : 504;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", justifyContent: "space-between", padding: 63, background: PAPER[profile.look_bg], color: ink, fontFamily: "Hanken, HankenExt", fontWeight: 500 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: photos.length ? 530 : 1074 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {face && <img src={face} alt="" width={104} height={104} style={{ borderRadius: 52, marginRight: 24, objectFit: "cover" }} />}
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ fontSize: name.length > 16 ? 44 : 58, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>{name}</div>
              <div style={{ fontSize: 28, color: soft }}>{`@${profile.username}`}</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {first && <div style={{ fontSize: 26, color: soft }}>{t("total")}</div>}
            {first && <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -4, lineHeight: 1.1, color: accent }}>{money(first.value, first.currency, lang)}</div>}
            {rest.length > 0 && <div style={{ fontSize: 28, color: soft }}>{rest.slice(0, 2).map((r) => `+ ${money(r.value, r.currency, lang)}`).join("  ")}</div>}
            {items.length > 0 && <div style={{ fontSize: 30, marginTop: 10 }}>{`${t("card_items", { n: items.length })}, ${t("card_got", { n: got })}`}</div>}
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: -1.3 }}>Maywish</div>
        </div>
        {photos.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", width: 504, height: 504, justifyContent: "space-between", alignContent: photos.length > 2 ? "space-between" : "center" }}>
            {photos.map((src, i) => (
              <div key={i} style={{ display: "flex", width: tile, height: tile, borderRadius: 18, background: "#fff", alignItems: "center", justifyContent: "center" }}>
                <img src={src} alt="" width={tile - 32} height={tile - 32} style={{ objectFit: "contain" }} />
              </div>
            ))}
          </div>
        )}
      </div>
    ),
    {
      ...size,
      headers: { "cache-control": "public, max-age=300" },
      fonts: [
        { name: "Hanken", data: latin500, weight: 500, style: "normal" }, { name: "Hanken", data: latin700, weight: 700, style: "normal" },
        { name: "HankenExt", data: ext500, weight: 500, style: "normal" }, { name: "HankenExt", data: ext700, weight: 700, style: "normal" },
      ],
    },
  );
}
