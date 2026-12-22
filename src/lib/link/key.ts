const TRACKING = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|gad_\w+|srsltid|msclkid|yclid|ttclid|igshid|igsh|mc_cid|mc_eid|_gl|adjust_\w+)$/i;

export function dropTracking(url: URL): URL {
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  return url;
}
const bareHost = (u: URL) => u.hostname.replace(/^(www|m)\./, "");

/** Ürünün asıl adresi. canonical: mağazanın sayfada bildirdiği adres. */
export function productUrl(raw: string, canonical?: string | null): string {
  const url = dropTracking(new URL(raw));
  if (canonical) {
    try {
      const c = dropTracking(new URL(canonical));
      // Bazı mağazalar her sayfada ana sayfayı gösterir; o adres ürünü belirtmez.
      if (bareHost(c) === bareHost(url) && c.pathname !== "/") return c.href;
    } catch {
      // Bozuk adres yok sayılır.
    }
  }
  return url.href;
}

/** Aynı ürünün farklı linklerini tek anahtarda toplar. */
export function productKey(raw: string, canonical?: string | null): string {
  const url = new URL(productUrl(raw, canonical));
  const steam = /^\/app\/(\d+)/.exec(url.pathname);
  if (url.hostname === "store.steampowered.com" && steam) return `store.steampowered.com/app/${steam[1]}`;
  url.searchParams.sort();
  return bareHost(url) + (url.port && `:${url.port}`) + url.pathname.replace(/\/+$/, "") + url.search;
}
