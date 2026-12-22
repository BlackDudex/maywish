import "server-only";
import { fetchData } from "./link/fetch";
import { parsePriceText } from "./link/parse";
import { allowPrivate } from "./link/preview";

export type Game = { appid: number; name: string; image_url: string | null; price: number | null; currency: string | null };

// Testler sahte bir Steam kullanır.
const test = allowPrivate ? process.env.STEAM_TEST_URL : undefined;
const API = test ?? "https://api.steampowered.com";
const COMMUNITY = test ?? "https://steamcommunity.com";
const MAX_GAMES = 200;
// Adres uzunluğu sınırına sığan ürün sayısı.
const BATCH = 40;

export const gameUrl = (appid: number) => `https://store.steampowered.com/app/${appid}`;

/** Profil linki, özel ad veya 17 haneli kimlik kabul eder. */
export function readSteamInput(raw: string): { id: string } | { vanity: string } | null {
  const text = raw.trim();
  const link = /^(?:https?:\/\/)?(?:www\.)?(?:steamcommunity\.com|store\.steampowered\.com\/wishlist)\/(profiles|id)\/([\w-]+)/i.exec(text);
  const value = link?.[2] ?? text;
  if (/^7656\d{13}$/.test(value) && link?.[1] !== "id") return { id: value };
  return /^[\w-]{2,32}$/.test(value) && link?.[1] !== "profiles" ? { vanity: value } : null;
}

type StoreItem = {
  success?: number; appid?: number; name?: string; visible?: boolean;
  assets?: { asset_url_format?: string; header?: string };
  best_purchase_option?: { formatted_final_price?: string };
};

/** Oyunların adı, görseli ve bugünkü fiyatı Steam'den okunur. */
export async function readGames(appids: number[], country: "TR" | "US"): Promise<Game[]> {
  const batches: number[][] = [];
  for (let i = 0; i < appids.length; i += BATCH) batches.push(appids.slice(i, i + BATCH));
  const answers = await Promise.all(batches.map(async (ids) => {
    const input = { ids: ids.map((appid) => ({ appid })), context: { language: "english", country_code: country, steam_realm: 1 }, data_request: { include_assets: true } };
    const body = JSON.parse(await fetchData(`${API}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`, { allowPrivate }));
    return (body?.response?.store_items ?? []) as StoreItem[];
  }));
  return answers.flat().flatMap((g) => {
    if (g.success !== 1 || g.visible === false || !g.appid || !g.name?.trim()) return [];
    const { asset_url_format: format, header } = g.assets ?? {};
    const offer = parsePriceText(g.best_purchase_option?.formatted_final_price ?? "");
    return [{
      appid: g.appid, name: g.name.trim().slice(0, 160),
      image_url: format && header ? `https://shared.akamai.steamstatic.com/store_item_assets/${format.replace("${FILENAME}", header)}` : null,
      price: offer?.price ?? null, currency: offer?.currency ?? null,
    }];
  });
}

/** null: profil bulunamadı. Boş dizi: liste boş veya gizli; Steam ikisini ayırmaz. */
export async function readWishlist(raw: string): Promise<number[] | null> {
  const who = readSteamInput(raw);
  if (!who) return null;
  let id = "id" in who ? who.id : undefined;
  if ("vanity" in who) id = /<steamID64>(\d{17})<\/steamID64>/.exec(await fetchData(`${COMMUNITY}/id/${who.vanity}?xml=1`, { allowPrivate }))?.[1];
  if (!id) return null;
  const body = JSON.parse(await fetchData(`${API}/IWishlistService/GetWishlist/v1/?steamid=${id}`, { allowPrivate }));
  const items = (body?.response?.items ?? []) as { appid: number; priority?: number }[];
  // Steam'de sıralanmamış oyunun önceliği 0'dır; onlar sona kalır.
  return items.sort((a, b) => (a.priority || 1e9) - (b.priority || 1e9)).slice(0, MAX_GAMES).map((i) => i.appid);
}
