import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { parseMerchants, shopLink } from "../src/lib/affiliate.ts";
import { readImport } from "../src/lib/csv.ts";
import { checkUrl, fetchImage, fetchPage, isPublicAddress, LinkError } from "../src/lib/link/fetch.ts";
import { productKey } from "../src/lib/link/key.ts";
import { parseCanonical, parseCurrency, parsePrice, parsePriceText, parseProduct } from "../src/lib/link/parse.ts";
import { safeNext, username } from "../src/lib/validation.ts";

const PAGE = "https://shop.example.com/p/oled?variant=2";
const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

test("fiyat biçimleri", () => {
  const cases: [unknown, number | null][] = [
    [1299, 1299], ["1299.00", 1299], ["1.299,00", 1299], ["1,299.00", 1299], ["1.299", 1299], ["12,5", 12.5],
    ["₺24.999,90", 24999.9], ["1 299,00 TL", 1299], ["1.234.567", 1234567], ["0.999", 1], ["749.990", 749990],
    ["", null], ["ücretsiz", null], [0, null], [-5, null], [null, null],
  ];
  for (const [input, expected] of cases) assert.equal(parsePrice(input), expected, String(input));
  assert.equal(parseCurrency("tl"), "TRY");
  assert.equal(parseCurrency("ZZZ"), null);
});

test("schema.org Product", () => {
  const p = parseProduct(
    ld({ "@graph": [{ "@type": "WebPage" }, { "@type": "Product", name: "OLED &amp; 27&quot;", image: ["/a.jpg"], offers: { "@type": "Offer", price: "749.90", priceCurrency: "USD" } }] }),
    PAGE,
  );
  assert.deepEqual(p, { name: 'OLED & 27"', imageUrl: "https://shop.example.com/a.jpg", price: 749.9, currency: "USD" });
});

test("birden çok ürün ve seçenek arasından sayfadakini seçer", () => {
  const p = parseProduct(
    ld([
      { "@type": "Product", name: "Öneri", url: "/p/baska", offers: { price: 5, priceCurrency: "USD" } },
      { "@type": "ProductGroup", name: "OLED", url: "/p/oled", hasVariant: [
        { "@type": "Product", name: "OLED 24", offers: { url: "/p/oled?variant=1", price: 500, priceCurrency: "USD" } },
        { "@type": "Product", name: "OLED 27", offers: { url: "/p/oled?variant=2", price: 700, priceCurrency: "USD" } }] },
    ]),
    PAGE,
  );
  assert.equal(p.name, "OLED 27");
  assert.equal(p.price, 700);
});

test("liste fiyatını değil satış fiyatını alır", () => {
  const p = parseProduct(
    ld({ "@type": "Product", name: "x", offers: { priceSpecification: [
      { priceType: "https://schema.org/StrikethroughPrice", price: 900, priceCurrency: "EUR" }, { price: 650, priceCurrency: "EUR" }] } }),
    PAGE,
  );
  assert.equal(p.price, 650);
});

test("Open Graph, microdata ve bozuk JSON", () => {
  const og = parseProduct(
    `<script type="application/ld+json">{bozuk</script><meta property="og:title" content="Kulaklık"><meta property="og:image" content="http://cdn.example.com/k.jpg"><meta property="product:price:amount" content="2.499,00"><meta property="product:price:currency" content="TRY">`,
    PAGE,
  );
  assert.deepEqual(og, { name: "Kulaklık", imageUrl: "https://cdn.example.com/k.jpg", price: 2499, currency: "TRY" });
  const micro = parseProduct(`<title>Klavye</title><span itemprop="price" content="99.5"></span><meta itemprop="priceCurrency" content="GBP">`, PAGE);
  assert.equal(micro.price, 99.5);
  const none = parseProduct(`<title>Sayfa</title><meta property="og:image" content="javascript:alert(1)">`, PAGE);
  assert.deepEqual(none, { name: "Sayfa", imageUrl: null, price: null, currency: null });
});

test("seçilen fiyat metni", () => {
  for (const [text, price, currency] of [["42.999,00 TL", 42999, "TRY"], ["€ 15.900", 15900, "EUR"], ["1.250 ₺", 1250, "TRY"], ["$89.99", 89.99, "USD"], ["Fiyat: 750 USD", 750, "USD"]] as const)
    assert.deepEqual(parsePriceText(text), { price, currency }, text);
  for (const text of ["", "42.999", "TL", "CA$ 20", "2024 model"]) assert.equal(parsePriceText(text), null, text);
});

test("iç ağ adresleri engellenir", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "100.64.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"])
    assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ["1.1.1.1", "2606:4700::1111"]) assert.equal(isPublicAddress(ip), true, ip);
  for (const u of ["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://localhost/", "http://a.com:8080/", "file:///etc/passwd", "https://u:p@a.com/", "javascript:alert(1)"])
    assert.throws(() => checkUrl(u), LinkError, u);
  // Ad çözümü iç ağa çıkarsa bağlantı kurulmaz.
  await assert.rejects(fetchPage("http://localhost.localdomain/"));
});

test("yönlendirme, sıkıştırma ve boyut", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/r") return res.writeHead(302, { location: "/p" }).end();
    if (req.url === "/loop") return res.writeHead(302, { location: "/loop" }).end();
    if (req.url === "/json") return res.writeHead(200, { "content-type": "application/json" }).end("{}");
    if (req.url === "/big") return res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end(gzipSync(Buffer.alloc(30e6, 97)));
    res.writeHead(200, { "content-type": "text/html; charset=windows-1254", "content-encoding": "gzip" }).end(gzipSync(Buffer.from([0xfe])));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const o = { allowPrivate: true };
  try {
    assert.deepEqual(await fetchPage(base + "/r", o), { url: base + "/p", html: "ş" });
    assert.ok((await fetchPage(base + "/big", o)).html.length < 5e6);
    await assert.rejects(fetchPage(base + "/loop", o));
    await assert.rejects(fetchPage(base + "/json", o));
  } finally {
    server.close();
  }
});

test("kullanıcı adı ve dönüş adresi", () => {
  assert.equal(username.parse(" Kuzey_1 "), "kuzey_1");
  for (const bad of ["ab", "a b c", "admin", "çelik", "x".repeat(21)]) assert.equal(username.safeParse(bad).success, false, bad);
  assert.equal(safeNext("/settings?a=1"), "/settings?a=1");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", undefined, "/a\nb"]) assert.equal(safeNext(bad), "/");
});

test("aynı ürünün linkleri tek anahtarda buluşur", () => {
  const key = "shop.com/p/1";
  for (const url of ["https://www.shop.com/p/1", "http://shop.com/p/1/?utm_source=x", "https://m.shop.com/p/1?gclid=2"]) assert.equal(productKey(url), key);
  assert.equal(productKey("https://shop.com/p/1?color=red&ref=9", "https://www.shop.com/p/1"), key);
  assert.equal(productKey("https://shop.com/p/1", "https://shop.com/"), key);
  assert.equal(productKey("https://shop.com/p/1", "https://baska.com/p/9"), key);
  assert.notEqual(productKey("https://shop.com/p?id=1"), productKey("https://shop.com/p?id=2"));
  assert.equal(productKey("https://store.steampowered.com/app/440/Team_Fortress_2/?l=turkish"), "store.steampowered.com/app/440");
  assert.equal(parseCanonical('<link rel="canonical" href="/p/1?a=1&amp;b=2">', "https://shop.com/x"), "https://shop.com/p/1?a=1&b=2");
  assert.equal(parseCanonical('<link rel="canonical" href="javascript:alert(1)">', "https://shop.com/x"), null);
});

test("Awin linki yalnızca onaylı mağazada kurulur", () => {
  const shops = parseMerchants("www.magaza.com:1234, bozuk, baska.com : 5");
  assert.deepEqual([...shops], [["magaza.com", "1234"], ["baska.com", "5"]]);
  const made = shopLink("https://www.magaza.com/p?a=1&b=2", "99", shops);
  assert.equal(made.ad, true);
  assert.deepEqual(Object.fromEntries(new URL(made.href).searchParams), { awinmid: "1234", awinaffid: "99", ued: "https://www.magaza.com/p?a=1&b=2" });
  for (const url of ["https://sahtemagaza.com/p", "https://magaza.com.kotu.com/p"]) assert.deepEqual(shopLink(url, "99", shops), { href: url, ad: false });
  assert.equal(shopLink("https://magaza.com/p", undefined, shops).ad, false);
});

test("CSV: başlık, ayraç, tırnak ve tekrar", () => {
  assert.deepEqual(readImport('\uFEFFAd;Fiyat;Link;Durum\r\n"Lamba; ""büyük""";1.299,00;https://a.com/1;Aldım\r\nVazo;5;https://a.com/2;istiyorum\r\nLinksiz;5;;\r\nVazo;5;https://a.com/2;\r\n'), {
    rows: [{ url: "https://a.com/1", name: 'Lamba; "büyük"', got: true }, { url: "https://a.com/2", name: "Vazo", got: false }], skipped: 2,
  });
  assert.deepEqual(readImport("Title,URL\nMasa,https://a.com/3").rows, [{ url: "https://a.com/3", name: "Masa", got: false }]);
  assert.deepEqual(readImport("https://a.com/4\nhttps://a.com/5\n").rows.map((r) => r.url), ["https://a.com/4", "https://a.com/5"]);
  assert.deepEqual(readImport("merhaba"), { rows: [], skipped: 0 });
});

test("kart fotoğrafı yalnızca gerçek JPEG veya PNG ise alınır", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const server = createServer((req, res) => {
    res.setHeader("content-type", req.url === "/svg" ? "image/svg+xml" : "image/png");
    res.end(req.url === "/a.png" ? png : "<svg/>");
  }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    assert.match(await fetchImage(`${base}/a.png`, { allowPrivate: true }), /^data:image\/png;base64,/);
    await assert.rejects(fetchImage(`${base}/svg`, { allowPrivate: true }), LinkError);
    await assert.rejects(fetchImage(`${base}/sahte`, { allowPrivate: true }), LinkError);
    await assert.rejects(fetchImage(`${base}/a.png`), LinkError);
  } finally {
    server.close();
  }
});
