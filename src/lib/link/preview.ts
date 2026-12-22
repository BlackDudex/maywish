import "server-only";
import { supabaseAdmin } from "../supabase/server";
import { checkUrl, fetchPage, LinkError } from "./fetch";
import type { Capture } from "../bookmarklet";
import { dropTracking } from "./key";
import { parseCanonical, parsePriceText, parseProduct } from "./parse";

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

// Amazon fiyatı yalnızca kendi API'sinden göstermeye izin veriyor; sayfasını okumuyoruz.
const UNSUPPORTED = /(^|\.)(amazon\.[a-z.]{2,6}|amzn\.[a-z]{2,3}|a\.co)$/;

export const allowPrivate = process.env.NODE_ENV !== "production" && process.env.LINK_PREVIEW_ALLOW_PRIVATE === "1";

export const shopName = (url: string) => new URL(url).hostname.replace(/^www\./, "");

export function cleanUrl(raw: string): string {
  const url = checkUrl(/^[a-z][a-z\d+.-]*:/i.test(raw.trim()) ? raw : `https://${raw.trim()}`, allowPrivate);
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
  let row: Omit<Preview, "id">;
  const { data: hit } = fresh
    ? { data: null }
    : await db
        .from("link_previews")
        .select(COLUMNS)
        .eq("url", url)
        // Tarayıcıdan gelen bilgi başka üyelere gösterilmez.
        .eq("source", "server")
        .in("status", ["ok", "partial"])
        .gte("fetched_at", new Date(Date.now() - CACHE_MS).toISOString())
        .order("fetched_at", { ascending: false })
        .limit(1)
        .maybeSingle<Preview>();
  if (hit) {
    const { status, name, image_url, price, currency, fetched_at, canonical } = hit;
    row = { url, status, name, image_url, price, currency, fetched_at, canonical, source: "server" };
  } else {
    const empty = { url, name: null, image_url: null, price: null, currency: null, canonical: null, fetched_at: new Date().toISOString(), source: "server" as const };
    if (UNSUPPORTED.test(new URL(url).hostname)) row = { ...empty, status: "unsupported" };
    else
      try {
        const page = await fetchPage(url, { allowPrivate });
        if (UNSUPPORTED.test(new URL(page.url).hostname)) row = { ...empty, status: "unsupported" };
        else {
          const p = parseProduct(page.html, page.url);
          row = { ...empty, status: p.price ? "ok" : "partial", name: p.name, image_url: p.imageUrl, price: p.price, currency: p.currency, canonical: parseCanonical(page.html, page.url) };
        }
      } catch (e) {
        const { name, message, code } = e as Error & { code?: string };
        console.warn("link preview failed", shopName(url), e instanceof LinkError ? message : (code ?? name));
        refused = e instanceof LinkError && [401, 403, 429, 503].includes(e.status);
        row = { ...empty, status: "failed" };
      }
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
