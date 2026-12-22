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

/** listed: ürün bir listeden geliyor; sayfanın kendi ürünü olmayabilir. */
function* walk(node: unknown, listed = false, depth = 0): Generator<{ node: Json; listed: boolean }> {
  if (depth > 6) return;
  if (Array.isArray(node)) for (const n of node) yield* walk(n, listed, depth + 1);
  else if (isObject(node)) {
    yield { node, listed };
    for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "object", "itemListElement", "item"])
      if (node[key]) yield* walk(node[key], listed || key === "itemListElement", depth + 1);
  }
}

/** Mağazaların sık yaptığı JSON hatalarını (metin içinde satır sonu, fazla virgül) düzelterek okur. */
export function looseJson(text: string): unknown {
  const source = text.trim().replace(/^(?:<!--|\/\*\s*<!\[CDATA\[\s*\*\/|<!\[CDATA\[)|(?:-->|\/\*\s*\]\]>\s*\*\/|\]\]>)$/g, "").replace(/;\s*$/, "");
  try {
    return JSON.parse(source);
  } catch {
    let out = "";
    let inString = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (inString) {
        if (c === "\\") out += c + (source[++i] ?? "");
        else if (c < " ") out += " ";
        else {
          out += c;
          if (c === '"') inString = false;
        }
      } else if (c === ",") {
        const next = /\S/.exec(source.slice(i + 1, i + 2000))?.[0];
        if (next && !",]}".includes(next)) out += c;
      } else {
        out += c;
        if (c === '"') inString = true;
      }
    }
    try {
      return JSON.parse(out);
    } catch {
      return null;
    }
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
      const url = readImage(v.contentUrl) ?? readImage(v.url);
      if (url) return url;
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
    for (const { node, listed } of walk(looseJson(script.rawText)))
      if (
        hasType(node, "Product", "ProductGroup", "IndividualProduct", "ProductModel", "Vehicle", "Car", "VideoGame", "Book") &&
        (!listed || sameUrl(node.url ?? node["@id"], page))
      )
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

const text = (el: HTMLElement) => decode(el.textContent).replace(/\s+/g, " ").trim();

function fromMeta(root: HTMLElement, host: string): ProductInfo {
  const meta = (...names: string[]) => {
    for (const n of names) {
      const el = root.querySelector(`meta[property="${n}"]`) ?? root.querySelector(`meta[name="${n}"]`);
      const content = el?.getAttribute("content")?.trim();
      if (content) return content;
    }
    return null;
  };
  const scope = root.querySelector('[itemtype*="schema.org/Product"]');
  const value = (el: HTMLElement | null | undefined) => (el ? (el.getAttribute("content") ?? el.textContent).trim() || null : null);
  const micro = (prop: string) => value(scope?.querySelector(`[itemprop="${prop}"]`) ?? root.querySelector(`[itemprop="${prop}"]`));
  // Marka ve yorumların da adı vardır; yalnızca doğrudan ürüne ait olanı al.
  const own = scope?.querySelectorAll('[itemprop="name"]').find((el) => el.parentNode?.closest("[itemscope]") === scope);
  const image = scope?.querySelector('[itemprop="image"]');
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
    name: value(own) ?? titleName(root, meta("og:title", "twitter:title") ?? text(root.querySelector("title") ?? root), meta("og:site_name"), host),
    imageUrl:
      meta("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src") ??
      image?.getAttribute("content") ?? image?.getAttribute("src") ?? image?.getAttribute("href") ??
      root.querySelector('link[rel="image_src"]')?.getAttribute("href") ?? null,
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

const plain = (s: string) => s.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/[^\p{L}\p{N}]/gu, "");

/** Sayfa başlığından mağaza adını ve "Fiyatı" gibi ekleri ayıklar. */
function titleName(root: HTMLElement, rawTitle: string, site: string | null, host: string): string | null {
  const title = decode(rawTitle).replace(/\s+/g, " ").trim();
  const heading = root.querySelector("h1");
  const h1 = heading ? text(heading) : "";
  if (h1.length >= 4 && h1.length <= 160 && plain(title).includes(plain(h1))) return h1;
  const shops = [site ? plain(decode(site)) : "", plain(host.replace(/^www\./, "")), plain(host.replace(/^www\./, "").split(".")[0])].filter((n) => n.length > 1);
  const parts = title.split(/\s+[|–—-]\s+/);
  while (parts.length > 1) {
    const last = plain(parts[parts.length - 1]);
    if (!shops.includes(last) && !/^fiyat(lar)?i(veözellikleri)?$/.test(last)) break;
    parts.pop();
  }
  return (parts.length === title.split(/\s+[|–—-]\s+/).length ? title : parts.join(" - ")) || null;
}

const DOLLARS: [RegExp, string][] = [[/\.ca$/, "CAD"], [/\.au$/, "AUD"], [/\.nz$/, "NZD"], [/\.sg$/, "SGD"], [/\.hk$/, "HKD"], [/\.mx$/, "MXN"]];
const NUMBER = String.raw`\d{1,3}(?:[.,\s']\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const MONEY = String.raw`₺|€|£|(?:US)?\$|TL|TRY|EUR|GBP|USD`;
const PRICE_TEXT = new RegExp(`^(\\D{0,24}?)(?:(${MONEY})\\s?(${NUMBER})|(${NUMBER})\\s?(${MONEY}))(?:\\s(?:TL|TRY|EUR|GBP|USD))?(\\D{0,16})$`, "i");
// Taksit, kargo, indirim tutarı ve eski fiyat, ürünün fiyatı değildir.
const NOT_PRICE_TEXT = /taksit|kargo|üzeri|indirim|kazan|puan|kupon|\bay\b|aylık|\+|%|month|\/\s?mo|shipping|deliver|\bover\b|\bsave\b|\boff\b|\bwas\b|\bfrom\b|\bpoints?\b|coupon|[-–]\s*$/i;
const NOT_PRICE_CLASS = /old|list-?price|strike|cross|previous|original|regular|compare|\brrp\b|msrp|\bwas\b|before|without|installment|taksit|shipping|cargo|kargo|saving|discount-?(amount|rate|badge)|coupon|basket|\bcart|sepet|eski|related|similar|recommend|carousel|slider/i;

/** Ekranda yazan tek bir fiyat: "72.649 TL". Kuruşu ayrı kutuda ayraçsız yazan sayfalar ("$25" + "99") okunmaz. */
function readMention(el: HTMLElement, host: string): Offer | "split" | null {
  const shown = text(el);
  if (shown.length < 2 || shown.length > 48) return null;
  const m = PRICE_TEXT.exec(shown);
  if (!m || NOT_PRICE_TEXT.test(m[1]) || NOT_PRICE_TEXT.test(m[6])) return null;
  const pieces: string[] = [];
  const collect = (n: HTMLElement) => {
    for (const c of n.childNodes) if (c.nodeType === 3) pieces.push(c.textContent); else collect(c as HTMLElement);
  };
  collect(el);
  if (pieces.filter((p) => /\d/.test(p)).length > 1) return "split";
  // "$25" hemen yanında "99": para birimi başta yazılınca kuruş komşu kutuda kalabilir.
  const around = m[2] && el.parentNode ? text(el.parentNode) : "";
  if (/^[.,]?\s?\d/.test(around.slice(around.indexOf(shown) + shown.length))) return "split";
  const mark = (m[2] ?? m[5]).toUpperCase();
  const currency = mark === "$" ? (DOLLARS.find(([tld]) => tld.test(host))?.[1] ?? "USD") : parseCurrency(mark);
  const price = parsePrice(m[3] ?? m[4]);
  return price && currency ? { price, currency } : null;
}

/**
 * Etiketi olmayan sayfada, ürün başlığının çevresindeki yazılı fiyat. Yanlış fiyat göstermek fiyatsız
 * kalmaktan kötüdür: birden çok fiyat varsa yalnızca sayfanın kendi verisinin doğruladığı tek fiyat alınır.
 */
function fromText(root: HTMLElement, html: string, host: string): Offer | null {
  const headings = root.querySelectorAll("h1").filter((h) => text(h));
  if (headings.length !== 1) return null;
  const skip = (el: HTMLElement, stop: HTMLElement) => {
    for (let n: HTMLElement | null = el; n && n !== stop; n = n.parentNode)
      if (/^(DEL|S|STRIKE|NAV|FOOTER|HEADER|ASIDE)$/.test(n.tagName ?? "") || NOT_PRICE_CLASS.test(`${n.getAttribute("class") ?? ""} ${n.id}`)) return true;
    return false;
  };
  for (let area = headings[0].parentNode, up = 0; area && up < 8 && !/^(BODY|HTML)$/.test(area.tagName ?? ""); area = area.parentNode, up++) {
    const found = new Map<string, Offer>();
    const done = new Set<HTMLElement | null>();
    let split = false;
    // Sondan başa gidildiği için içteki öğe, kendisini saran öğeden önce gelir.
    for (const el of area.querySelectorAll("*").reverse()) {
      if (done.has(el)) {
        done.add(el.parentNode);
        continue;
      }
      if (/^(SCRIPT|STYLE|H1|OPTION|TEMPLATE)$/.test(el.tagName)) continue;
      const offer = readMention(el, host);
      if (!offer) continue;
      done.add(el.parentNode);
      if (skip(el, area)) continue;
      if (offer === "split") split = true;
      else found.set(`${offer.price} ${offer.currency}`, offer);
    }
    if (split && !found.size) return null;
    if (!found.size) continue;
    const offers = [...found.values()];
    if (offers.length === 1 && !split) return offers[0];
    const data = new Set<number | null>();
    for (const m of html.matchAll(/(?:price|fiyat|\bvalue)["'\w-]{0,24}\s*[:=]\s*\\?["']?(\d[\d.,]*)/gi)) data.add(parsePrice(m[1]));
    const confirmed = offers.filter((o) => data.has(o.price));
    return confirmed.length === 1 ? confirmed[0] : null;
  }
  return null;
}

/** Mağazanın ürün yerine gösterdiği "robot musun" sayfası. Aşılmaz; okuma reddedilmiş sayılır. */
export function isChallenge(html: string, pageUrl: string): boolean {
  const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? "";
  return (
    /^\s*(pardon our interruption|just a moment|bir dakika lütfen|attention required|access denied|robot check|are you a (robot|human)|verify you are human|security check|güvenlik (doğrulaması|kontrolü)|request blocked)/i.test(decode(title)) ||
    /\/(challenge|captcha|splashui)(\/|$)/i.test(new URL(pageUrl).pathname)
  );
}

const SHORT_WORDS = /^(ve|ile|için|and|of|the|for|with|in)$/;
/** Sayfa okunamadığında adresteki ürün adı: /asus-rog-mouse_u27277 → "Asus Rog Mouse". */
export function nameFromUrl(raw: string): string | null {
  let best: string[] = [];
  for (const part of new URL(raw).pathname.split("/")) {
    let slug = part;
    try {
      slug = decodeURIComponent(part);
    } catch {
      // Bozuk kodlama olduğu gibi kalır.
    }
    slug = slug.replace(/\.(html?|aspx?|php)$/i, "").replace(/^_+/, "").replace(/(?:[-_](?:pm?|dp|sku|prd|u|i|o))?[-_]?(?:HBC?V?\w{8,}|[a-z]?\d{4,})$/i, "").replace(/-pm?$/i, "");
    const words = slug.split(/[-_+\s]+/).filter(Boolean);
    if (words.length > best.length && words.some((w) => /\p{L}{3}/u.test(w))) best = words;
  }
  if (best.length < 2) return null;
  const name = best.map((w, i) => (i && SHORT_WORDS.test(w) ? w : /\d/.test(w) && w.length < 6 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");
  return name.slice(0, 160).trim();
}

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

/** Mağaza sayfasındaki ürünü okur: önce yapılandırılmış veri (schema.org, Open Graph), sonra ekrandaki fiyat. */
export function parseProduct(html: string, pageUrl: string): ProductInfo {
  const page = new URL(pageUrl);
  const root = parse(html, { blockTextElements: { script: true, style: false, noscript: false } });
  const ld = fromJsonLd(root, page);
  const meta = fromMeta(root, page.hostname);
  const name = ld?.name ?? meta.name;
  const priced = ld?.price ? ld : meta.price ? meta : fromText(root, html, page.hostname);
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
    price: priced?.price ?? null,
    currency: priced?.currency ?? null,
  };
}
