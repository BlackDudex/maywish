// Testlerin link okuduğu sahte mağaza. /fiyat?k=...&v=... o anahtarlı lambanın fiyatını değiştirir.
import { createServer } from "node:http";

const prices = new Map();
const product = (name, amount, currency) => `<!doctype html><title>${name}</title>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "Product", name, image: "https://img.example/urun.svg",
  offers: { "@type": "Offer", price: amount, priceCurrency: currency },
})}</script>`;

createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/fiyat") prices.set(url.searchParams.get("k"), url.searchParams.get("v"));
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
