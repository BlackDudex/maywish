import "server-only";
import { supabaseAdmin } from "../supabase/server";
import { checkUrl, fetchPage, LinkError } from "./fetch";
import type { Capture } from "../bookmarklet";
import { dropTracking } from "./key";
import { isChallenge, nameFromUrl, parseCanonical, parsePriceText, parseProduct } from "./parse";
import { readSteam } from "./steam";

export type Preview = {
  id: string;
  url: string;
  status: "ok" | "partial" | "unsupported" | "failed";
  name: string | null;
  image_url: string | null;
  price: number | null;
  currency: string | null;
  fetched_at: string;
  canonical: string | null;
  source: "server" | "browser";
  /** Okunamadıysa: mağaza isteği geri mi çevirdi. Yalnızca yeni okumada bulunur. */
  refused?: boolean;
};
const COLUMNS = "id, url, status, name, image_url, price, currency, fetched_at, canonical, source";
const HOURLY_LIMIT = 40;
const CACHE_MS = 60 * 60 * 1000;
/** Mağaza o an yanıt vermezse, sunucunun bu süre içinde okuduğu son fiyat tarihiyle birlikte kullanılır. */
const FALLBACK_MS = 7 * 24 * 60 * 60 * 1000;

// Amazon fiyatı yalnızca kendi API'sinden göstermeye izin veriyor; sayfasını okumuyoruz.
const UNSUPPORTED = /(^|\.)(amazon\.[a-z.]{2,6}|amzn\.[a-z]{2,3}|a\.co)$/;

export const allowPrivate = process.env.NODE_ENV !== "production" && process.env.LINK_PREVIEW_ALLOW_PRIVATE === "1";

export const shopName = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Mağaza uygulamalarının paylaştığı "Şu ürüne bak: https://..." metninden de linki alır. */
export function cleanUrl(raw: string): string {
  const text = raw.trim();
  const shared = /https?:\/\/[^\s<>"]+/i.exec(text)?.[0];
  const url = checkUrl(shared ?? (/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`), allowPrivate);
  return dropTracking(url).href;
}

/** Üyenin saatlik okuma hakkı doldu mu. */
export async function overLimit(userId: string): Promise<boolean> {
  const { count, error } = await supabaseAdmin()
    .from("link_previews")
    .select("id", { count: "exact", head: true })
    .eq("requested_by", userId)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if (error) throw error;
  return (count ?? 0) >= HOURLY_LIMIT;
}

type Row = Omit<Preview, "id" | "refused">;

/** Son sunucu okuması. Tarayıcıdan gelen bilgi başka üyelere gösterilmez. */
async function lastRead(url: string, maxAge: number, statuses: Preview["status"][]): Promise<Row | null> {
  const { data } = await supabaseAdmin()
    .from("link_previews")
    .select(COLUMNS)
    .eq("url", url)
    .eq("source", "server")
    .in("status", statuses)
    .gte("fetched_at", new Date(Date.now() - maxAge).toISOString())
    .order("fetched_at", { ascending: false })
    .limit(1)
    .maybeSingle<Preview>();
  if (!data) return null;
  const { status, name, image_url, price, currency, fetched_at, canonical } = data;
  return { url, status, name, image_url, price, currency, fetched_at, canonical, source: "server" };
}

async function readShop(url: string): Promise<{ row: Row; refused: boolean }> {
  const empty = { url, name: nameFromUrl(url), image_url: null, price: null, currency: null, canonical: null, fetched_at: new Date().toISOString(), source: "server" as const };
  if (UNSUPPORTED.test(new URL(url).hostname)) return { row: { ...empty, status: "unsupported" }, refused: false };
  try {
    const steam = await readSteam(url);
    if (steam) return { row: { ...empty, ...steam, status: steam.price ? "ok" : "partial" }, refused: false };
    const page = await fetchPage(url, { allowPrivate });
    // Kısa link mağazaya çıktıysa ürün, mağazanın adresiyle kaydedilir.
    const final = cleanUrl(page.url);
    const moved = new URL(final).hostname !== new URL(url).hostname;
    if (UNSUPPORTED.test(new URL(final).hostname))
      return { row: { ...empty, url: final, name: nameFromUrl(final) ?? empty.name, status: "unsupported" }, refused: false };
    if (isChallenge(page.html, page.url)) throw new LinkError("challenge page", 403);
    const p = parseProduct(page.html, page.url);
    return {
      row: { ...empty, url: moved && p.price ? final : url, status: p.price ? "ok" : "partial", name: p.name ?? empty.name, image_url: p.imageUrl, price: p.price, currency: p.currency, canonical: parseCanonical(page.html, page.url) },
      refused: false,
    };
  } catch (e) {
    const { name, message, code } = e as Error & { code?: string };
    console.warn("link preview failed", shopName(url), e instanceof LinkError ? message : (code ?? name));
    return { row: { ...empty, status: "failed" }, refused: e instanceof LinkError && [401, 403, 429, 503].includes(e.status) };
  }
}

/** userId, çağıran işlemde doğrulanmış olmalı. fresh: önbelleği atlar. */
export async function createPreview(userId: string, raw: string, fresh = false): Promise<Preview | "limit" | "invalid"> {
  let url: string;
  try {
    url = cleanUrl(raw);
  } catch {
    return "invalid";
  }
  if (await overLimit(userId)) return "limit";
  const db = supabaseAdmin();

  let refused = false;
  let row = fresh ? null : await lastRead(url, CACHE_MS, ["ok", "partial"]);
  if (!row) {
    ({ row, refused } = await readShop(url));
    // Fiyat yenilenirken eski fiyat yenisiymiş gibi gösterilmez.
    const old = row.status === "failed" && !fresh ? await lastRead(url, FALLBACK_MS, ["ok"]) : null;
    if (old) [row, refused] = [old, false];
  }
  const { data, error } = await db.from("link_previews").insert({ ...row, requested_by: userId }).select(COLUMNS).single<Preview>();
  if (error) throw error;
  return refused ? { ...data, refused } : data;
}

/**
 * Üyenin tarayıcısındaki sayfadan gelen bilgi. Önce sunucu kendisi okumayı dener;
 * tarayıcıdan gelen fiyat değiştirilebilir olduğu için yalnızca bu olmazsa kullanılır ve öyle işaretlenir.
 */
export async function createBrowserPreview(userId: string, capture: Capture): Promise<Preview | "limit" | "invalid"> {
  const own = await createPreview(userId, capture.url);
  if (typeof own === "string" || own.status === "ok" || own.status === "unsupported") return own;
  const page = parseProduct(capture.html, own.url);
  const picked = parsePriceText(capture.selection) ?? page;
  const { data, error } = await supabaseAdmin()
    .from("link_previews")
    .update({
      source: "browser",
      status: picked.price ? "ok" : "partial",
      name: page.name ?? own.name,
      image_url: page.imageUrl ?? own.image_url,
      price: picked.price,
      currency: picked.currency,
    })
    .eq("id", own.id)
    .select(COLUMNS)
    .single<Preview>();
  if (error) throw error;
  return data;
}

/** Yalnızca önizlemeyi isteyen üye kullanabilir. */
export async function getPreview(userId: string, id: string): Promise<Preview | null> {
  const { data } = await supabaseAdmin()
    .from("link_previews")
    .select(COLUMNS)
    .eq("id", id)
    .eq("requested_by", userId)
    .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
    .maybeSingle<Preview>();
  return data;
}
