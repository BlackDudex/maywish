/** AWIN_MERCHANTS: "magaza.com:1234,baska.com:5678" */
export function parseMerchants(value: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (value ?? "").split(",")) {
    const match = /^\s*([a-z0-9.-]+\.[a-z]{2,})\s*:\s*(\d+)\s*$/i.exec(part);
    if (match) out.set(match[1].toLowerCase().replace(/^www\./, ""), match[2]);
  }
  return out;
}

const publisher = process.env.AWIN_PUBLISHER_ID?.trim();
const merchants = parseMerchants(process.env.AWIN_MERCHANTS);

/** Onay veren mağazanın linkini Awin linkine çevirir. ad: sayfada satış ortağı linki diye belirtilmeli. */
export function shopLink(url: string, id = publisher, shops = merchants): { href: string; ad: boolean } {
  if (!id || !/^\d+$/.test(id) || !shops.size) return { href: url, ad: false };
  const host = new URL(url).hostname;
  for (const [shop, merchant] of shops)
    if (host === shop || host.endsWith(`.${shop}`))
      return { href: `https://www.awin1.com/cread.php?${new URLSearchParams({ awinmid: merchant, awinaffid: id, ued: url })}`, ad: true };
  return { href: url, ad: false };
}
