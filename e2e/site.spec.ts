import { randomBytes } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const MAIL = "http://127.0.0.1:54324/api/v1";
const SHOP = "http://localhost:4555";
const PASSWORD = "Deneme-parola-1";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const newUser = () => { const username = `u_${randomBytes(5).toString("hex")}`; return { username, email: `${username}@example.com` }; };

const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.route("https://img.example/**", (r) => r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#eee9e1"/><path d="M150 130l20-60h60l20 60zM196 130h8v90h-8zM165 220h70v10h-70z" fill="#8a6a48"/></svg>',
    }));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

async function mailLink(email: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const { messages } = await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const mail = await (await fetch(`${MAIL}/message/${messages[0].ID}`)).json();
    link = mail.HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&");
    await fetch(`${MAIL}/messages`, { method: "DELETE", body: JSON.stringify({ IDs: [messages[0].ID] }) });
  }).toPass();
  return link;
}
async function member(page: Page) {
  const user = newUser();
  const { error } = await admin.auth.admin.createUser({ email: user.email, password: PASSWORD, email_confirm: true, user_metadata: { username: user.username } });
  if (error) throw error;
  await logIn(page, user.email);
  await expect(page).toHaveURL(`/${user.username}`);
  return user;
}
async function logIn(page: Page, email: string, password = PASSWORD) {
  if (!page.url().includes("/login")) await page.goto("/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Parola", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}
async function add(page: Page, path: string) {
  await page.getByLabel("Ürün linki").fill(SHOP + path);
  await page.getByRole("button", { name: "Bilgileri getir" }).click();
}

test("kayıt, e-posta doğrulama, çıkış ve giriş", async ({ page }, info) => {
  const user = newUser();
  await page.goto("/");
  await page.screenshot({ path: info.outputPath("ana.png"), fullPage: true });
  await noOverflow(page);
  await page.getByRole("link", { name: "Ücretsiz hesap aç" }).click();
  await page.getByLabel("Kullanıcı adı").fill("Admin");
  await page.getByLabel("E-posta").fill(user.email);
  await page.getByLabel("Parola").fill(PASSWORD);
  await page.getByRole("button", { name: "Hesap aç" }).click();
  await expect(page.getByText("Bu kullanıcı adı alınmış.")).toBeVisible();
  await expect(page.getByLabel("E-posta")).toHaveValue(user.email);
  await page.screenshot({ path: info.outputPath("kayit.png"), fullPage: true });
  await page.getByLabel("Kullanıcı adı").fill(user.username);
  await page.getByLabel("Parola").fill(PASSWORD);
  await page.getByRole("button", { name: "Hesap aç" }).click();
  await expect(page.getByRole("heading", { name: "E-postanı kontrol et" })).toBeVisible();
  const link = await mailLink(user.email);

  await page.goto("/login");
  await logIn(page, user.email);
  await expect(page.getByText("Önce e-postana gelen doğrulama linkine tıkla.")).toBeVisible();
  await page.goto(link);
  await expect(page).toHaveURL(`/${user.username}`);
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("link", { name: "Giriş yap" })).toBeVisible();
  // Link ikinci kez çalışmaz ama kullanıcı ne yapacağını görür.
  await page.goto(link);
  await expect(page.getByText("E-postan doğrulandıysa şimdi giriş yapabilirsin.")).toBeVisible();
  await logIn(page, user.email, "yanlis-parola");
  await expect(page.getByText("E-posta veya parola yanlış.")).toBeVisible();
  await logIn(page, user.email);
  await expect(page).toHaveURL(`/${user.username}`);
});

test("kayıtlı e-postayla kayıt, hesabın varlığını belli etmez", async ({ page, browser }) => {
  const user = await member(page);
  const other = await (await browser.newContext({ locale: "tr-TR" })).newPage();
  await other.goto("/signup");
  await other.getByLabel("Kullanıcı adı").fill(newUser().username);
  await other.getByLabel("E-posta").fill(user.email);
  await other.getByLabel("Parola").fill(PASSWORD);
  await other.getByRole("button", { name: "Hesap aç" }).click();
  await expect(other.getByRole("heading", { name: "E-postanı kontrol et" })).toBeVisible();
});

test("parola yenileme", async ({ page }) => {
  const user = await member(page);
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.getByRole("link", { name: "Giriş yap" }).click();
  await page.getByRole("link", { name: "Parolamı unuttum" }).click();
  await expect(page.getByRole("heading", { name: "Parolanı yenile" })).toBeVisible();
  await page.getByLabel("E-posta").fill(user.email);
  await page.getByRole("button", { name: "Link gönder" }).click();
  await expect(page.getByText("Bu adrese kayıtlı bir hesap varsa")).toBeVisible();
  await page.goto(await mailLink(user.email));
  await page.getByLabel("Yeni parola").fill("Yepyeni-parola-2");
  await page.getByRole("button", { name: "Parolayı kaydet" }).click();
  await expect(page.getByText("Parolan değişti.")).toBeVisible();
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.getByRole("link", { name: "Giriş yap" }).click();
  await logIn(page, user.email, "Yepyeni-parola-2");
  await expect(page).toHaveURL(`/${user.username}`);
});

test("linkten ürün ekleme, alma, fiyat yenileme ve silme", async ({ page }, info) => {
  const user = await member(page);
  await add(page, `/lamba?k=${user.username}`);
  await expect(page.getByLabel("Ürün adı")).toHaveValue("Ahşap masa lambası");
  await expect(page.getByText("₺1.249,90")).toBeVisible();
  await expect(page.locator("input[name=price]")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("ekle.png"), fullPage: true });
  await page.getByRole("button", { name: "Listeme ekle" }).click();
  const lamp = page.getByRole("listitem").filter({ hasText: "Ahşap masa lambası" });
  await expect(lamp).toBeVisible();

  await add(page, "/kulaklik");
  await page.getByLabel("Bu ürün bende var").check();
  await page.getByRole("button", { name: "Listeme ekle" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await add(page, "/fiyatsiz");
  await expect(page.getByText("Bu sayfada fiyat bulunamadı.")).toBeVisible();
  await page.getByRole("button", { name: "Listeme ekle" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await add(page, "/kapali");
  await expect(page.getByText("Bu mağaza sitemizin sayfayı okumasını reddetti.")).toBeVisible();
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await page.getByLabel("Ürün linki").fill("https://www.amazon.com.tr/dp/B0TEST");
  await page.getByRole("button", { name: "Bilgileri getir" }).click();
  await expect(page.getByText("Bu mağaza fiyatının otomatik okunmasına izin vermiyor.")).toBeVisible();
  await page.getByRole("button", { name: "Vazgeç" }).click();

  await lamp.getByRole("button", { name: "Aldım" }).click();
  await expect(lamp.getByText("tarihinde alındı")).toBeVisible();
  await fetch(`${SHOP}/fiyat?k=${user.username}&v=999`);
  await lamp.getByRole("button", { name: "Fiyatı yenile" }).click();
  await expect(lamp.getByText("₺999")).toBeVisible();
  await expect(page.locator(".stats")).toContainText("2 / 3");
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("profil.png"), fullPage: true });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({ path: info.outputPath("profil-koyu.png"), fullPage: true });

  await page.getByRole("link", { name: "İstiyorum" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  const vase = page.getByRole("listitem").filter({ hasText: "Seramik vazo" });
  await vase.getByRole("button", { name: "Sil" }).click();
  await vase.getByRole("button", { name: "Silinsin mi?" }).click();
  await expect(page.getByText("Bu bölümde ürün yok.")).toBeVisible();
  await page.goto(`/${user.username.toUpperCase()}`);
  await expect(page).toHaveURL(`/${user.username}`);
});

test("ayarlar, gizlilik, fotoğraf ve hesap silme", async ({ page, browser }, info) => {
  const user = await member(page);
  await add(page, "/lamba?k=gizli");
  await page.getByRole("button", { name: "Listeme ekle" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  const visitor = await (await browser.newContext({ locale: "tr-TR" })).newPage();
  await visitor.goto(`/${user.username}`);
  await expect(visitor.getByText("₺1.249,90").first()).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Sil" })).toHaveCount(0);
  await expect(visitor.getByLabel("Ürün linki")).toHaveCount(0);

  await page.getByRole("link", { name: "Profili düzenle" }).click();
  await page.getByLabel("Görünen ad").fill("Ayşe Yılmaz");
  await page.getByLabel("Hakkında").fill("Ev, kitap ve kahve.");
  const profile = page.locator("section").filter({ has: page.getByRole("heading", { name: "Profil", exact: true }) });
  await profile.getByRole("button", { name: "Kaydet" }).click();
  await expect(profile.getByText("Kaydedildi.")).toBeVisible();
  await expect(page.getByLabel("Hakkında")).toHaveValue("Ev, kitap ve kahve.");

  await page.locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await page.locator("h1").screenshot() });
  await expect(page.locator("main img.avatar")).toBeVisible();
  await page.screenshot({ path: info.outputPath("ayarlar.png"), fullPage: true });
  await noOverflow(page);

  const privacy = page.locator("section").filter({ has: page.getByRole("heading", { name: "Gizlilik" }) });
  await privacy.getByLabel("Fiyatlar ve toplam değer görünsün").uncheck();
  await privacy.getByRole("button", { name: "Kaydet" }).click();
  await expect(privacy.getByText("Kaydedildi.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Ayşe Yılmaz" })).toBeVisible();
  expect(await visitor.content()).not.toMatch(/1[.,]?249/);
  await privacy.getByLabel("Profilim herkese açık").uncheck();
  const saved = page.waitForResponse((r) => r.request().method() === "POST");
  await privacy.getByRole("button", { name: "Kaydet" }).click();
  await saved;
  await expect(async () => expect((await visitor.reload())!.status()).toBe(404)).toPass();

  const data = await (await page.request.get("/settings/export")).json();
  expect(data.items).toHaveLength(1);
  expect((await visitor.request.get("/settings/export")).status()).toBe(401);

  await page.getByLabel(/kalıcı olarak silinir/).fill("yanlis");
  await page.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click();
  await expect(page.getByText("Kullanıcı adı eşleşmiyor.")).toBeVisible();
  await page.getByLabel(/kalıcı olarak silinir/).fill(user.username);
  await page.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click();
  await expect(page.getByText("Hesabın ve verilerin silindi.")).toBeVisible();
  await logIn(page, user.email);
  await expect(page.getByText("E-posta veya parola yanlış.")).toBeVisible();
});

test("korumalı sayfalar, dil ve kullanıcı adı seçme", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL("/login?next=%2Fsettings");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await page.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
  // Google/Discord ile gelen kişinin kullanıcı adı henüz yoktur.
  const user = newUser();
  await admin.auth.admin.createUser({ email: user.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: "Deniz" } });
  await logIn(page, user.email);
  await expect(page).toHaveURL("/welcome");
  await page.getByLabel("Kullanıcı adı").fill(user.username);
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(page).toHaveURL(`/${user.username}`);
  await expect(page.getByRole("heading", { name: "Deniz" })).toBeVisible();
  expect((await page.goto("/olmayan_uye"))!.status()).toBe(404);
});

test("sunucuyu reddeden mağazadan tarayıcı düğmesiyle ekleme", async ({ page, context }, info) => {
  await member(page);
  await page.getByRole("link", { name: "tarayıcı düğmesiyle ekle" }).click();
  await expect(page).toHaveURL("/items/add");
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("link", { name: "Giriş yap" })).toBeVisible();
  await page.goto("/items/add");
  const button = page.getByText("Maywish'e ekle", { exact: true });
  await expect(button).toHaveAttribute("href", /^javascript:/);
  const code = decodeURIComponent((await button.getAttribute("href"))!.slice("javascript:".length));
  await page.screenshot({ path: info.outputPath("dugme.png"), fullPage: true });
  await noOverflow(page);
  const press = async (path: string, select?: string) => {
    const shop = await context.newPage();
    await shop.goto(SHOP + path);
    if (select) await shop.locator(select).selectText();
    const opened = context.waitForEvent("page");
    await shop.evaluate(code);
    return opened;
  };

  // Giriş yapmadan basılırsa ürün girişten sonra kaldığı yerden sürer.
  const user = newUser();
  await admin.auth.admin.createUser({ email: user.email, password: PASSWORD, email_confirm: true, user_metadata: { username: user.username } });
  const first = await press("/kapali");
  await first.getByRole("main").getByRole("link", { name: "Giriş yap" }).click();
  await expect(first).toHaveURL(/login/);
  await logIn(first, user.email);
  await expect(first.getByLabel("Ürün adı")).toHaveValue("Oyuncu monitörü");
  await expect(first.getByText("₺7.499")).toBeVisible();
  await first.getByRole("button", { name: "Listeme ekle" }).click();
  await expect(first).toHaveURL(`/${user.username}`);
  await expect(first.getByRole("listitem").getByText("Üyenin tarayıcısından okundu")).toBeVisible();

  const none = await press("/kapali-etiketsiz");
  await expect(none.getByText("Fiyat bulunamadı.")).toBeVisible();
  const picked = await press("/kapali-etiketsiz", "#fiyat");
  await expect(picked.getByText("₺15.250")).toBeVisible();
  await noOverflow(picked);

  // Tarayıcıdan gelen fiyat başka üyeye önbellekten gösterilmez.
  const { data } = await admin.from("link_previews").select("source").eq("url", `${SHOP}/kapali`).eq("source", "browser");
  expect(data!.length).toBeGreaterThan(0);
  await first.getByLabel("Ürün linki").fill(`${SHOP}/kapali`);
  await first.getByRole("button", { name: "Bilgileri getir" }).click();
  await expect(first.getByText("Bu mağaza sitemizin sayfayı okumasını reddetti.")).toBeVisible();
});
