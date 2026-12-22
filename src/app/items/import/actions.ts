"use server";
import { z } from "zod";
import type { Key } from "@/i18n";
import { getLang } from "@/i18n/server";
import { requireMember } from "@/lib/auth";
import { cleanUrl, createPreview, overLimit } from "@/lib/link/preview";
import { saveItem } from "@/lib/save";
import { gameUrl, readGames, readWishlist, type Game } from "@/lib/steam";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export type RowResult = "added" | "no_price" | "duplicate" | "failed" | "limit";
const row = z.object({ url: z.string().max(2048), name: z.string().max(160), got: z.boolean(), listId: z.uuid().nullable() });

async function has(userId: string, urls: string[]): Promise<Set<string>> {
  const { data, error } = await (await supabaseServer()).from("items").select("url").eq("user_id", userId).in("url", urls);
  if (error) throw new Error(error.message);
  return new Set(data.map((i) => i.url));
}

/** Dosyadaki tek satır. Fiyat dosyadan alınmaz, mağazanın sayfasından okunur. */
export async function importLink(input: z.infer<typeof row>): Promise<RowResult> {
  const member = await requireMember();
  const parsed = row.safeParse(input);
  if (!parsed.success) return "failed";
  const { url, name, got, listId } = parsed.data;
  let clean: string;
  try {
    clean = cleanUrl(url);
  } catch {
    return "failed";
  }
  if ((await has(member.id, [clean])).size) return "duplicate";
  const preview = await createPreview(member.id, clean);
  if (preview === "limit") return "limit";
  const title = preview === "invalid" ? "" : name.trim() || preview.name;
  if (preview === "invalid" || !title) return "failed";
  if (!(await saveItem(member.id, preview, { name: title, got, listId }))) return "failed";
  return preview.price === null ? "no_price" : "added";
}

const country = async () => ((await getLang()) === "tr" ? "TR" : "US");

/** Her Steam okuması üyenin saatlik okuma hakkından bir tane kullanır. */
async function spend(userId: string): Promise<boolean> {
  if (await overLimit(userId)) return false;
  const { error } = await supabaseAdmin().from("link_previews").insert({ requested_by: userId, url: "steam:wishlist", status: "unsupported" });
  if (error) throw error;
  return true;
}

export async function findSteam(profile: string): Promise<{ games?: (Game & { owned: boolean })[]; error?: Key }> {
  const member = await requireMember();
  if (typeof profile !== "string" || profile.length > 200) return { error: "err_steam_profile" };
  if (!(await spend(member.id))) return { error: "err_link_limit" };
  try {
    const ids = await readWishlist(profile);
    if (!ids) return { error: "err_steam_profile" };
    if (!ids.length) return { error: "err_steam_empty" };
    const [games, owned] = await Promise.all([readGames(ids, await country()), has(member.id, ids.map(gameUrl))]);
    const order = new Map(ids.map((id, i) => [id, i]));
    games.sort((a, b) => order.get(a.appid)! - order.get(b.appid)!);
    return { games: games.map((g) => ({ ...g, owned: owned.has(gameUrl(g.appid)) })) };
  } catch (e) {
    console.warn("steam wishlist failed", (e as Error).message);
    return { error: "err_steam" };
  }
}

/** Tarayıcıdan yalnızca oyun numaraları alınır; ad ve fiyat Steam'den yeniden okunur. */
export async function importSteam(appids: number[], listId: string | null): Promise<{ added?: number; error?: Key }> {
  const member = await requireMember();
  const parsed = z.object({ appids: z.array(z.int().positive()).min(1).max(200), listId: z.uuid().nullable() }).safeParse({ appids, listId });
  if (!parsed.success) return { error: "err_generic" };
  if (!(await spend(member.id))) return { error: "err_link_limit" };
  try {
    const owned = await has(member.id, appids.map(gameUrl));
    const wanted = [...new Set(parsed.data.appids)].filter((id) => !owned.has(gameUrl(id)));
    const games = await readGames(wanted, await country());
    const fetched_at = new Date().toISOString();
    let added = 0;
    // Listenin sırası korunsun diye en önemli oyun en son eklenir.
    for (const g of wanted.map((id) => games.find((x) => x.appid === id)).reverse()) {
      if (!g) continue;
      const read = { url: gameUrl(g.appid), name: g.name, image_url: g.image_url, price: g.price, currency: g.currency, fetched_at, canonical: null, source: "server" as const };
      if (await saveItem(member.id, read, { name: g.name, got: false, listId: parsed.data.listId })) added++;
    }
    return added ? { added } : { error: "err_generic" };
  } catch (e) {
    console.warn("steam import failed", (e as Error).message);
    return { error: "err_steam" };
  }
}
