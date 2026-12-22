import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { checkUrl, fetchPage, isPublicAddress, LinkError } from "../src/lib/link/fetch.ts";
import { isChallenge, looseJson, nameFromUrl, parseCurrency, parsePrice, parsePriceText, parseProduct } from "../src/lib/link/parse.ts";
import { parseSteam } from "../src/lib/link/steam.ts";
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

test("bozuk JSON-LD: yorumda satır sonu, fazla virgül, sonda noktalı virgül", () => {
  const p = parseProduct(
    `<script type="application/ld+json">{"@type":"Product","name":"INNO3D RTX 5070 Ekran Kart&#x131;","image":"https://cdn.example.com/a.jpg","review":[{"reviewBody":"İyi, güzel\n\tteşekkürler \\"harika\\", }",},],,"offers":{"@type":"Offer","price":"72649","priceCurrency":"TRY",},};</script>`,
    PAGE,
  );
  assert.deepEqual(p, { name: "INNO3D RTX 5070 Ekran Kartı", imageUrl: "https://cdn.example.com/a.jpg", price: 72649, currency: "TRY" });
  assert.equal(looseJson("{hiç değil"), null);
});

test("görsel listesi ve listeden gelen ürünler", () => {
  const p = parseProduct(ld({ "@type": "Product", name: "Ayakkabı", image: { contentUrl: ["https://cdn.example.com/1.jpg", "https://cdn.example.com/2.jpg"] } }), PAGE);
  assert.equal(p.imageUrl, "https://cdn.example.com/1.jpg");
  const items = [{ item: { "@type": "Product", name: "Başka", url: "/p/baska", offers: { price: 5, priceCurrency: "USD" } } }];
  const list = parseProduct(`<title>Kategori</title>${ld({ "@type": "ItemList", itemListElement: items })}`, PAGE);
  assert.deepEqual([list.name, list.price], ["Kategori", null]);
});

test("ekrandaki fiyat", () => {
  const price = (body: string, url = PAGE) => {
    const p = parseProduct(`<title>Lamba</title><header><b>99 TL</b></header><main><div><h1>Lamba</h1></div>${body}</main>`, url);
    return p.price && `${p.price} ${p.currency}`;
  };
  assert.equal(price('<p id="m"> 72.649 <span>TL</span></p>'), "72649 TRY");
  assert.equal(price('<span class="oldPrice">15.919 TL</span><del>16.000 TL</del><div class="newPrice"><ins>14.486,29 TL</ins></div>'), "14486.29 TRY");
  assert.equal(price('<div>4.999 ₺</div><div class="priceinstallment">1.666,33₺ x 3 ay</div><p>500 TL üzeri kargo bedava</p><p>100 TL indirim</p>'), "4999 TRY");
  assert.equal(price("<b>$1,299.00</b>"), "1299 USD");
  assert.equal(price("<b>$1,299.00</b>", "https://shop.example.ca/p/1"), "1299 CAD");
  // Kuruşu ayrı kutuda yazan sayfa 100 kat yanlış okunmamalı.
  assert.equal(price("<b>$25<sup>99</sup></b>"), null);
  assert.equal(price("<b><i>$25</i><sup>99</sup></b>"), null);
  // Birden çok fiyat: yalnızca sayfa verisinin doğruladığı alınır.
  assert.equal(price("<b>500 TL</b><b>700 TL</b>"), null);
  assert.equal(price('<b>500 TL</b><b>700 TL</b><script>x({"unit_sale_price":700.00})</script>'), "700 TRY");
  assert.equal(price('<b>500 TL</b><b>700 TL</b><script>x({"price":700,"listPrice":500})</script>'), null);
  assert.equal(price("<p>2024 model</p>"), null);
});

test("ürün adı", () => {
  const name = (html: string, url = "https://www.itopya.com/x") => parseProduct(html, url).name;
  assert.equal(name('<meta property="og:title" content="ASUS ROG Mouse | ITOPYA">'), "ASUS ROG Mouse");
  assert.equal(name('<meta property="og:title" content="Kitaplık - BILLY | IKEA"><meta property="og:site_name" content="IKEA">'), "Kitaplık - BILLY");
  assert.equal(name('<title>Nike Ayakkabı - Fiyatı</title>'), "Nike Ayakkabı");
  assert.equal(name('<title>ELDEN RING Steam\'de %35 İndirimli</title><div itemscope itemtype="http://schema.org/Product"><span itemprop="name">ELDEN RING</span></div>'), "ELDEN RING");
  assert.equal(name('<title>Lamba Fiyatı ve Yorumları</title><h1>Lamba</h1>'), "Lamba");
});

test("adresten ürün adı", () => {
  for (const [url, expected] of [
    ["https://www.itopya.com/asus-rog-strix-impact-iii-rgb-beyaz-kablosuz-gaming-mouse_u27277", "Asus Rog Strix Impact Iii Rgb Beyaz Kablosuz Gaming Mouse"],
    ["https://www.trendyol.com/nike/erkek-spor-ayakkabi-p-822362022", "Erkek Spor Ayakkabi"],
    ["https://www.hepsiburada.com/airpods-pro-kilif-p-HBCV00002IE5SI", "Airpods Pro Kilif"],
    ["https://www.vatanbilgisayar.com/inno3d-geforce-rtx-5070-ekran-karti.html", "Inno3d Geforce Rtx 5070 Ekran Karti"],
    ["https://www.ebay.com/itm/157601398772", null], ["https://example.com/", null], ["https://ty.gl/abc123", null],
  ] as const) assert.equal(nameFromUrl(url), expected, url);
});

test("robot sorgusu sayfası ürün sayılmaz", () => {
  assert.equal(isChallenge("<title>Pardon Our Interruption...</title>", PAGE), true);
  assert.equal(isChallenge("<title>x</title>", "https://www.ebay.com/splashui/challenge?ap=1"), true);
  assert.equal(isChallenge("<title>Robot süpürge</title>", PAGE), false);
});

test("Steam cevabı", () => {
  const reply = (data: unknown) => JSON.stringify({ 12: { success: true, data } });
  assert.deepEqual(parseSteam(reply({ name: "ELDEN RING", header_image: "https://cdn.example.com/h.jpg", price_overview: { currency: "USD", final: 2599 } }), "12"),
    { name: "ELDEN RING", imageUrl: "https://cdn.example.com/h.jpg", price: 25.99, currency: "USD" });
  assert.equal(parseSteam(reply({ name: "Bedava" }), "12")?.price, null);
  assert.equal(parseSteam('{"12":{"success":false}}', "12"), null);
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
  let flaky = 0;
  const server = createServer((req, res) => {
    if (req.url === "/r") return res.writeHead(302, { location: "/p" }).end();
    if (req.url === "/cookie")
      return req.headers.cookie === "a=1" ? res.writeHead(200, { "content-type": "text/html" }).end("tamam") : res.writeHead(302, { location: "/cookie", "set-cookie": ["a=1; Path=/", "b=2; Domain=example.com"] }).end();
    if (req.url === "/refresh") return res.writeHead(200, { "content-type": "text/html" }).end('<meta http-equiv="refresh" content="0; url=/p">');
    if (req.url === "/flaky" && !flaky++) return req.socket.destroy();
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
    assert.equal((await fetchPage(base + "/cookie", o)).html, "tamam");
    assert.equal((await fetchPage(base + "/refresh", o)).url, base + "/p");
    assert.equal((await fetchPage(base + "/flaky", o)).html, "ş");
    assert.equal((await fetchPage(base + "/json", { ...o, json: true })).html, "{}");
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
