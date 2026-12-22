import { parse, type HTMLElement } from "node-html-parser";

export type ProductInfo = {
  name: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
};

type Json = Record<string, unknown>;
type Offer = { price: number; currency: string };

/** "1.299,00", "1,299.00", "₺1.299" ve 1299 biçimlerini sayıya çevirir. */
export function parsePrice(value: unknown): number | null {
  if (typeof value === "number") return valid(value);
  if (typeof value !== "string") return null;
  let text = (value.match(/\d[\d.,\s\u00a0\u202f']*/)?.[0] ?? "").replace(/[\s\u00a0\u202f']/g, "").replace(/[.,]$/, "");
  if (!text) return null;
  const dot = text.lastIndexOf(".");
  const comma = text.lastIndexOf(",");
  const last = Math.max(dot, comma);
  if (last >= 0) {
    const mark = text[last];
    const other = mark === "." ? "," : ".";
    const decimals = text.length - last - 1;
    const repeated = text.indexOf(mark) !== last;
    // Tek ayraç ve üç hane belirsizdir: "1.299" binlik sayılır, "0.999" ondalık.
    const thousands = repeated || (decimals === 3 && !text.includes(other) && !/^0/.test(text));
    text = thousands
      ? text.replace(/[.,]/g, "")
      : text.slice(0, last).replace(/[.,]/g, "") + "." + text.slice(last + 1);
  }
  return valid(Number(text));
}

function valid(n: number): number | null {
  return Number.isFinite(n) && n > 0 && n < 1e12 ? Math.round(n * 100) / 100 : null;
}

const SYMBOLS: Record<string, string> = { "₺": "TRY", TL: "TRY", "€": "EUR", "£": "GBP", US$: "USD" };

export function parseCurrency(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toUpperCase();
  if (SYMBOLS[text]) return SYMBOLS[text];
  if (!/^[A-Z]{3}$/.test(text)) return null;
  try {
    // Geçersiz kodlar para birimi yazdırırken hata verir.
    return Intl.supportedValuesOf("currency").includes(text) ? text : null;
  } catch {
    return null;
  }
}

/** Üyenin sayfada seçtiği fiyat metni: "42.999,00 TL", "€ 15.900". */
export function parsePriceText(text: string): Offer | null {
  const price = parsePrice(text);
  const mark = /₺|€|£|(?<![A-Z])(?:US)?\$|(?<![A-Z])[A-Z]{2,3}(?![A-Z])/i.exec(text.toUpperCase())?.[0];
  const currency = parseCurrency(mark === "$" ? "USD" : mark);
  return price && currency ? { price, currency } : null;
}

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const hasType = (o: Json, ...names: string[]) =>
  list(o["@type"]).some((t) => typeof t === "string" && names.includes(t.replace(/^https?:\/\/schema\.org\//, "")));

function* walk(node: unknown, depth = 0): Generator<Json> {
  if (depth > 6) return;
  if (Array.isArray(node)) for (const n of node) yield* walk(n, depth + 1);
  else if (isObject(node)) {
    yield node;
    for (const key of ["@graph", "mainEntity", "itemListElement", "item"]) if (node[key]) yield* walk(node[key], depth + 1);
  }
}

function readOffer(offer: unknown): Offer | null {
  if (!isObject(offer)) return null;
  const specs = list(offer.priceSpecification).filter(isObject);
  // Üstü çizili liste fiyatı satış fiyatı değildir.
  const spec = specs.find((s) => !/ListPrice|StrikethroughPrice|SRP|MSRP/.test(String(s.priceType ?? "")));
  const price = parsePrice(offer.price ?? offer.lowPrice ?? spec?.price);
  const currency = parseCurrency(offer.priceCurrency ?? spec?.priceCurrency);
  if (price && currency) return { price, currency };
  for (const inner of list(offer.offers)) {
    const found = readOffer(inner);
    if (found) return found;
  }
  return null;
}

function readImage(value: unknown): string | null {
  for (const v of list(value)) {
    if (typeof v === "string" && v) return v;
    if (isObject(v)) {
      const url = v.contentUrl ?? v.url;
      if (typeof url === "string" && url) return url;
    }
  }
  return null;
}

const sameUrl = (value: unknown, page: URL) => {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value, page);
    return u.pathname === page.pathname && (!u.search || u.search === page.search);
  } catch {
    return false;
  }
};

function fromJsonLd(root: HTMLElement, page: URL): ProductInfo | null {
  const products: Json[] = [];
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(script.rawText.trim().replace(/^<!--|-->$/g, ""));
    } catch {
      continue;
    }
    for (const node of walk(data))
      if (hasType(node, "Product", "ProductGroup", "IndividualProduct", "ProductModel", "Vehicle", "Car", "VideoGame", "Book"))
        products.push(node);
  }
  if (!products.length) return null;
  // Sayfada önerilen başka ürünler de olabilir: önce adresi tutan, sonra ilk ürün.
  const product = products.find((p) => sameUrl(p.url ?? p["@id"], page)) ?? products[0];
  const variants = list(product.hasVariant).filter(isObject);
  const variant = variants.find((v) => sameUrl(v.url ?? v["@id"], page) || list(v.offers).some((o) => isObject(o) && sameUrl(o.url, page)));
  const sources = [variant, product, ...variants].filter((s): s is Json => !!s);
  let offer: Offer | null = null;
  for (const s of sources) {
    const offers = list(s.offers);
    const exact = offers.find((o) => isObject(o) && typeof o.url === "string" && new RegExp("\\?").test(o.url) && sameUrl(o.url, page));
    offer = readOffer(exact) ?? offers.map(readOffer).find(Boolean) ?? null;
    if (offer) break;
  }
  const name = [variant?.name, product.name].find((n): n is string => typeof n === "string" && !!n.trim()) ?? null;
  return {
    name,
    imageUrl: readImage(variant?.image) ?? readImage(product.image),
    price: offer?.price ?? null,
    currency: offer?.currency ?? null,
  };
}

function fromMeta(root: HTMLElement): ProductInfo {
  const meta = (...names: string[]) => {
    for (const n of names) {
      const el = root.querySelector(`meta[property="${n}"]`) ?? root.querySelector(`meta[name="${n}"]`);
      const content = el?.getAttribute("content")?.trim();
      if (content) return content;
    }
    return null;
  };
  const micro = (prop: string) => {
    const el = root.querySelector(`[itemprop="${prop}"]`);
    return el ? (el.getAttribute("content") ?? el.textContent).trim() || null : null;
  };
  const pairs = [
    [meta("product:sale_price:amount"), meta("product:sale_price:currency")],
    [meta("product:price:amount", "og:price:amount"), meta("product:price:currency", "og:price:currency")],
    [micro("price"), micro("priceCurrency")],
  ];
  let price: number | null = null;
  let currency: string | null = null;
  for (const [p, c] of pairs) {
    price = parsePrice(p);
    currency = parseCurrency(c);
    if (price && currency) break;
  }
  return {
    name: meta("og:title", "twitter:title") ?? (root.querySelector("title")?.textContent.trim() || null),
    imageUrl: meta("og:image:secure_url", "og:image", "twitter:image"),
    price: price && currency ? price : null,
    currency: price && currency ? currency : null,
  };
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

/** Mağazanın sayfada bildirdiği asıl adres; ürün anahtarında kullanılır. */
export function parseCanonical(html: string, pageUrl: string): string | null {
  const href = parse(html).querySelector('link[rel="canonical"]')?.getAttribute("href");
  try {
    const url = href ? new URL(decode(href), pageUrl) : null;
    return url && /^https?:$/.test(url.protocol) && url.href.length <= 2048 ? url.href : null;
  } catch {
    return null;
  }
}

/** Mağaza sayfasındaki yapılandırılmış veriyi (schema.org, Open Graph) okur. */
export function parseProduct(html: string, pageUrl: string): ProductInfo {
  const page = new URL(pageUrl);
  const root = parse(html, { blockTextElements: { script: true, style: false, noscript: false } });
  const ld = fromJsonLd(root, page);
  const meta = fromMeta(root);
  const name = ld?.name ?? meta.name;
  const priced = ld?.price ? ld : meta;
  let imageUrl: string | null = null;
  for (const candidate of [ld?.imageUrl, meta.imageUrl]) {
    if (!candidate || imageUrl) continue;
    try {
      const u = new URL(decode(candidate), page);
      if (u.protocol === "http:") u.protocol = "https:";
      if (u.protocol === "https:" && u.href.length <= 2048) imageUrl = u.href;
    } catch {
      // Bozuk görsel adresi yok sayılır.
    }
  }
  return {
    name: name ? decode(name).replace(/\s+/g, " ").trim().slice(0, 160) || null : null,
    imageUrl,
    price: priced.price,
    currency: priced.currency,
  };
}
