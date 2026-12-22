import "server-only";
import { supabaseServer } from "./supabase/server";

export type Item = {
  id: string; url: string; shop: string; name: string; image_url: string | null; price: number | null; currency: string | null;
  price_checked_at: string | null; price_source: "server" | "browser"; status: "want" | "got"; got_at: string | null; created_at: string;
  list_id: string | null; product_id: string | null;
};
const COLUMNS = "id, url, shop, name, image_url, price, currency, price_checked_at, price_source, status, got_at, created_at, list_id, product_id";
export type List = { id: string; name: string; is_public: boolean };

export async function ownItems(userId: string): Promise<Item[]> {
  const { data, error } = await (await supabaseServer())
    .from("items").select(COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(500).returns<Item[]>();
  if (error) throw new Error(error.message);
  return data;
}
export async function publicItems(username: string): Promise<Item[]> {
  const { data, error } = await (await supabaseServer()).rpc("public_items", { profile_username: username });
  if (error) throw new Error(error.message);
  return data as Item[];
}

/** Gizli listeyi veritabanı kuralı yalnızca sahibine gösterir. */
export async function listsOf(userId: string): Promise<List[]> {
  const { data, error } = await (await supabaseServer())
    .from("lists").select("id, name, is_public").eq("user_id", userId).order("created_at").returns<List[]>();
  if (error) throw new Error(error.message);
  return data;
}

/** Para birimleri birbirine çevrilmez; her biri ayrı toplanır, en büyük grup başta gelir. */
export function totals(items: Item[]): { currency: string; value: number }[] {
  const sums = new Map<string, { value: number; count: number }>();
  for (const { price, currency } of items) {
    if (price === null || !currency) continue;
    const s = sums.get(currency) ?? { value: 0, count: 0 };
    sums.set(currency, { value: s.value + Math.round(price * 100), count: s.count + 1 });
  }
  return [...sums].sort((a, b) => b[1].count - a[1].count).map(([currency, s]) => ({ currency, value: s.value / 100 }));
}
