import "server-only";
import { supabaseAdmin } from "../supabase/server";
import { checkUrl, fetchPage, LinkError } from "./fetch";
import { parseProduct } from "./parse";

export type Preview = {
  id: string;
  url: string;
  status: "ok" | "partial" | "unsupported" | "failed";
  name: string | null;
  image_url: string | null;
  price: number | null;
  currency: string | null;
  fetched_at: string;
};
const COLUMNS = "id, url, status, name, image_url, price, currency, fetched_at";
const HOURLY_LIMIT = 40;
const CACHE_MS = 60 * 60 * 1000;

// Amazon fiyatı yalnızca kendi API'sinden göstermeye izin veriyor; sayfasını okumuyoruz.
const UNSUPPORTED = /(^|\.)(amazon\.[a-z.]{2,6}|amzn\.[a-z]{2,3}|a\.co)$/;

const allowPrivate = process.env.NODE_ENV !== "production" && process.env.LINK_PREVIEW_ALLOW_PRIVATE === "1";

export const shopName = (url: string) => new URL(url).hostname.replace(/^www\./, "");

function cleanUrl(raw: string): string {
  const url = checkUrl(/^[a-z][a-z\d+.-]*:/i.test(raw.trim()) ? raw : `https://${raw.trim()}`, allowPrivate);
  for (const key of [...url.searchParams.keys()]) if (/^(utm_\w+|fbclid|gclid|msclkid|igshid)$/i.test(key)) url.searchParams.delete(key);
  return url.href;
}

/** userId, çağıran işlemde doğrulanmış olmalı. fresh: önbelleği atlar. */
export async function createPreview(userId: string, raw: string, fresh = false): Promise<Preview | "limit" | "invalid"> {
  let url: string;
  try {
    url = cleanUrl(raw);
  } catch {
    return "invalid";
  }
  const db = supabaseAdmin();
  const { count, error: countError } = await db
    .from("link_previews")
    .select("id", { count: "exact", head: true })
    .eq("requested_by", userId)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if (countError) throw countError;
  if ((count ?? 0) >= HOURLY_LIMIT) return "limit";

  let row: Omit<Preview, "id">;
  const { data: hit } = fresh
    ? { data: null }
    : await db
        .from("link_previews")
        .select(COLUMNS)
        .eq("url", url)
        .in("status", ["ok", "partial"])
        .gte("fetched_at", new Date(Date.now() - CACHE_MS).toISOString())
        .order("fetched_at", { ascending: false })
        .limit(1)
        .maybeSingle<Preview>();
  if (hit) {
    const { status, name, image_url, price, currency, fetched_at } = hit;
    row = { url, status, name, image_url, price, currency, fetched_at };
  } else {
    const empty = { url, name: null, image_url: null, price: null, currency: null, fetched_at: new Date().toISOString() };
    if (UNSUPPORTED.test(new URL(url).hostname)) row = { ...empty, status: "unsupported" };
    else
      try {
        const page = await fetchPage(url, { allowPrivate });
        if (UNSUPPORTED.test(new URL(page.url).hostname)) row = { ...empty, status: "unsupported" };
        else {
          const p = parseProduct(page.html, page.url);
          row = { ...empty, status: p.price ? "ok" : "partial", name: p.name, image_url: p.imageUrl, price: p.price, currency: p.currency };
        }
      } catch (e) {
        if (!(e instanceof LinkError)) console.warn("link preview failed", shopName(url), (e as Error).name);
        row = { ...empty, status: "failed" };
      }
  }
  const { data, error } = await db.from("link_previews").insert({ ...row, requested_by: userId }).select(COLUMNS).single<Preview>();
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
