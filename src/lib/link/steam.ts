import { fetchPage } from "./fetch.ts";
import type { ProductInfo } from "./parse.ts";

type Details = { success?: boolean; data?: { name?: string; header_image?: string; price_overview?: { currency?: string; final?: number } } };

/** Steam'in cevabını okur; "final" kuruş cinsindendir. */
export function parseSteam(json: string, app: string): ProductInfo | null {
  const entry = (JSON.parse(json) as Record<string, Details | undefined> | null)?.[app];
  if (!entry?.success || !entry.data?.name) return null;
  const { name, header_image, price_overview: p } = entry.data;
  const priced = !!p && typeof p.final === "number" && p.final > 0 && /^[A-Z]{3}$/.test(p.currency ?? "");
  return {
    name: name.slice(0, 160),
    imageUrl: header_image?.startsWith("https://") ? header_image : null,
    price: priced ? p.final! / 100 : null,
    currency: priced ? p.currency! : null,
  };
}

/** Oyun sayfası yaş sorabildiği için Steam'in kendi veri adresi kullanılır. Steam linki değilse veya cevap yoksa null. */
export async function readSteam(url: string): Promise<{ name: string | null; image_url: string | null; price: number | null; currency: string | null } | null> {
  const { hostname, pathname } = new URL(url);
  const app = hostname === "store.steampowered.com" ? /^\/app\/(\d+)/.exec(pathname)?.[1] : undefined;
  if (!app) return null;
  try {
    const { html } = await fetchPage(`https://store.steampowered.com/api/appdetails?appids=${app}&filters=basic,price_overview`, { json: true });
    const p = parseSteam(html, app);
    return p && { name: p.name, image_url: p.imageUrl, price: p.price, currency: p.currency };
  } catch {
    return null;
  }
}
