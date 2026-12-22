import "server-only";
import { productKey, productUrl } from "./link/key";
import { shopName, type Preview } from "./link/preview";
import { supabaseAdmin } from "./supabase/server";

export const today = () => new Date().toISOString().slice(0, 10);

type Read = Pick<Preview, "url" | "name" | "image_url" | "price" | "currency" | "fetched_at" | "canonical" | "source"> & { status?: Preview["status"] };
const DAY_MS = 24 * 3600_000;

/** Ürünü ortak kaydına bağlar. Üyenin tarayıcısından gelen bilgi ortak kayda girmez. */
export async function attachProduct(p: Read): Promise<string | null> {
  // Okunamayan sayfada ad linkten tahmin edilir; tahmin ortak kayda girmez.
  if (p.source !== "server" || !p.name || p.status === "failed" || p.status === "unsupported") return null;
  // Mağaza yanıt vermediği için kullanılan eski fiyat, ortak kayıttaki yenisini ezmez.
  const priced = p.price !== null && p.currency !== null && Date.now() - Date.parse(p.fetched_at) < DAY_MS;
  const { data, error } = await supabaseAdmin()
    .from("products")
    .upsert({
      key: productKey(p.url, p.canonical), url: productUrl(p.url, p.canonical), shop: shopName(p.url), name: p.name,
      // Bu okumada bulunmayan bilgi eskisini silmez.
      ...(p.image_url && { image_url: p.image_url }),
      ...(priced && { price: p.price, currency: p.currency, price_checked_at: p.fetched_at }),
    }, { onConflict: "key" })
    .select("id")
    .single<{ id: string }>();
  if (error) console.warn("product link failed", error.message);
  return data?.id ?? null;
}

/** userId doğrulanmış olmalı. Fiyat yalnızca sunucunun kaydettiği okumadan gelir. productId: ortak kaydı zaten bilinen ürün. */
export async function saveItem(userId: string, p: Read, { name, got, listId }: { name: string; got: boolean; listId: string | null }, productId?: string): Promise<boolean> {
  const priced = p.price !== null && p.currency !== null;
  const { error } = await supabaseAdmin().from("items").insert({
    user_id: userId,
    url: p.url,
    shop: shopName(p.url),
    name,
    image_url: p.image_url,
    price: priced ? p.price : null,
    currency: priced ? p.currency : null,
    price_checked_at: priced ? p.fetched_at : null,
    price_source: p.source,
    status: got ? "got" : "want",
    got_at: got ? today() : null,
    list_id: listId,
    product_id: productId ?? (await attachProduct(p)),
  });
  return !error;
}
