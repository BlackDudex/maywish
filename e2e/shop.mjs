// Testlerin link okuduğu sahte mağaza. /fiyat?k=...&v=... o anahtarlı lambanın fiyatını değiştirir.
import { createServer } from "node:http";

// Gerçek Steam yanıtlarının biçiminde iki oyun; biri ücretsiz.
const games = {
  1245620: { name: "ELDEN RING", best_purchase_option: { final_price_in_cents: "2599", formatted_final_price: "$25.99" } },
  440: { name: "Team Fortress 2", is_free: true },
};
function steam(url) {
  if (url.pathname.endsWith("/id/deneme")) return ["text/xml", "<profile><steamID64>76561197960287930</steamID64></profile>"];
  if (url.pathname.includes("/id/")) return ["text/xml", "<response><error>yok</error></response>"];
  if (url.pathname.includes("GetWishlist"))
    return ["application/json", JSON.stringify({ response: url.searchParams.get("steamid") === "76561197960287930" ? { items: [{ appid: 440, priority: 0 }, { appid: 1245620, priority: 1 }] } : {} })];
  const { ids } = JSON.parse(url.searchParams.get("input_json"));
  return ["application/json", JSON.stringify({ response: { store_items: ids.map(({ appid }) => ({
    appid, success: 1, visible: true, ...games[appid], assets: { asset_url_format: `steam/apps/${appid}/\${FILENAME}?t=1`, header: "header.jpg" } })) } })];
}

const prices = new Map();
const product = (name, amount, currency) => `<!doctype html><title>${name}</title>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "Product", name, image: "https://img.example/urun.svg",
  offers: { "@type": "Offer", price: amount, priceCurrency: currency },
})}</script>`;

createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/fiyat") prices.set(url.searchParams.get("k"), url.searchParams.get("v"));
  if (url.pathname.startsWith("/steam/")) { const [type, body] = steam(url); return res.setHeader("content-type", type), res.end(body); }
  // Sunucunun okumasını reddeden, üyenin tarayıcısına açık mağazalar.
  if (url.pathname.startsWith("/kapali") && /Maywish/.test(req.headers["user-agent"])) return res.writeHead(403).end();
  res.setHeader("content-type", "text/html; charset=utf-8");
  if (url.pathname === "/lamba") return res.end(product("Ahşap masa lambası", prices.get(url.searchParams.get("k")) ?? "1249.90", "TRY"));
  if (url.pathname === "/kulaklik") return res.end(product("Kablosuz kulaklık", "89", "USD"));
  if (url.pathname === "/kapali") return res.end(product("Oyuncu monitörü", "7499", "TRY"));
  if (url.pathname === "/kapali-etiketsiz") return res.end('<!doctype html><title>Bisiklet</title><p id="fiyat">15.250 TL</p>');
  if (url.pathname === "/fiyatsiz") return res.end("<!doctype html><title>Seramik vazo</title>");
  res.end("ok");
}).listen(4555);
