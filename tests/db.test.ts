// Yerel Supabase'e karşı çalışır: npx supabase start, sonra npm run test:db
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { LOOK } from "../src/lib/look.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
assert.match(url, /127\.0\.0\.1|localhost/, "Bu test yalnızca yerel veritabanında çalışır.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);
const anon = createClient(url, key, options);
const tag = Math.random().toString(36).slice(2, 8);
const users: string[] = [];

async function member(name: string, metadata: object = { username: `${name}_${tag}` }) {
  const login = { email: `${name}-${tag}@example.com`, password: "Deneme-parola-1" };
  const { data, error } = await admin.auth.admin.createUser({ ...login, email_confirm: true, user_metadata: metadata });
  assert.ifError(error);
  users.push(data.user!.id);
  const db = createClient(url, key, options);
  assert.ifError((await db.auth.signInWithPassword(login)).error);
  return { id: data.user!.id, username: `${name}_${tag}`, db };
}
let a: Awaited<ReturnType<typeof member>>;
let b: Awaited<ReturnType<typeof member>>;
let item: string;

before(async () => {
  [a, b] = await Promise.all([member("ayse"), member("bora")]);
  const { data, error } = await admin.from("items")
    .insert({ user_id: a.id, url: "https://a.com/1", shop: "a.com", name: "Lamba", price: 100, currency: "TRY" }).select("id").single();
  assert.ifError(error);
  item = data!.id;
});
after(async () => { for (const id of users) await admin.auth.admin.deleteUser(id); });

const denied = (r: { error: { code?: string } | null }) => assert.equal(r.error?.code, "42501");
const set = (db: SupabaseClient, id: string, values: object) => db.from("profiles").update(values).eq("id", id).select("id");

test("kullanıcı adı: kayıt, çakışma, ayrılmış ad", async () => {
  const taken = await member("cem", { username: a.username.toUpperCase(), full_name: "Cem K" });
  const reserved = await member("deniz", { username: "admin" });
  const { data } = await admin.from("profiles").select("username, display_name").in("id", [taken.id, reserved.id]);
  assert.deepEqual(data!.map((p) => p.username), [null, null]);
  assert.ok(data!.some((p) => p.display_name === "Cem K"));
  assert.equal((await anon.rpc("username_available", { candidate: a.username.toUpperCase() })).data, false);
  assert.equal((await anon.rpc("username_available", { candidate: `bos_${tag}` })).data, true);
  assert.equal((await set(b.db, b.id, { username: a.username })).error?.code, "23505");
  assert.equal((await set(b.db, b.id, { username: "settings" })).error?.code, "23514");
});

test("başkasının profili ve ürünü değiştirilemez", async () => {
  assert.deepEqual((await set(b.db, a.id, { bio: "x" })).data, []);
  assert.deepEqual((await b.db.from("items").select("id")).data, []);
  assert.deepEqual((await b.db.from("items").delete().eq("id", item).select("id")).data, []);
  denied(await anon.from("items").select("id"));
  denied(await a.db.from("profiles").update({ created_at: "2020-01-01" }).eq("id", a.id));
  assert.equal((await set(a.db, a.id, { avatar_path: `${b.id}/x.jpg` })).error?.code, "23514");
});

test("fiyat ve önizleme tarayıcıdan yazılamaz", async () => {
  denied(await a.db.from("items").update({ price: 1 }).eq("id", item));
  denied(await a.db.from("items").update({ price_source: "server" }).eq("id", item));
  denied(await a.db.from("items").insert({ user_id: a.id, url: "https://a.com", shop: "a", name: "x", price: 1, currency: "TRY" }));
  denied(await a.db.from("link_previews").select("id"));
  assert.ifError((await a.db.from("items").update({ name: "Masa lambası" }).eq("id", item)).error);
});

test("gizli fiyat ve gizli profil ziyaretçiye gönderilmez", async () => {
  const see = async () => (await anon.rpc("public_items", { profile_username: a.username })).data;
  assert.equal((await see())[0].price, 100);
  await set(a.db, a.id, { show_prices: false });
  const [hidden] = await see();
  assert.deepEqual([hidden.name, hidden.price, hidden.currency, hidden.price_checked_at], ["Masa lambası", null, null, null]);
  await set(a.db, a.id, { is_public: false });
  assert.deepEqual(await see(), []);
  assert.deepEqual((await b.db.from("profiles").select("id").eq("id", a.id)).data, []);
  assert.equal((await a.db.from("profiles").select("id").eq("id", a.id)).data!.length, 1);
});

test("liste: başkasınınki değiştirilemez, gizli olan ve içindeki ürün görünmez", async () => {
  await set(a.db, a.id, { is_public: true, show_prices: true });
  const made = await a.db.from("lists").insert({ name: "Oda", is_public: false }).select("id").single();
  assert.ifError(made.error);
  const list = made.data!.id;
  denied(await b.db.from("lists").insert({ name: "x", user_id: a.id }));
  denied(await anon.from("lists").insert({ name: "x" }));
  assert.deepEqual((await b.db.from("lists").update({ name: "x" }).eq("id", list).select("id")).data, []);
  assert.deepEqual((await b.db.from("lists").delete().eq("id", list).select("id")).data, []);
  // Kendi ürünü başkasının listesine konamaz.
  const { data: other } = await admin.from("items").insert({ user_id: b.id, url: "https://a.com/2", shop: "a.com", name: "Vazo" }).select("id").single();
  assert.equal((await b.db.from("items").update({ list_id: list }).eq("id", other!.id)).error?.code, "23503");

  const see = async () => (await anon.rpc("public_items", { profile_username: a.username })).data.length;
  const lists = async () => (await anon.from("lists").select("id").eq("user_id", a.id)).data!.length;
  assert.equal(await see(), 1);
  assert.ifError((await a.db.from("items").update({ list_id: list }).eq("id", item)).error);
  assert.deepEqual([await see(), await lists()], [0, 0]);
  await a.db.from("lists").update({ is_public: true }).eq("id", list);
  assert.deepEqual([await see(), await lists()], [1, 1]);
  await set(a.db, a.id, { is_public: false });
  assert.equal(await lists(), 0);
  await set(a.db, a.id, { is_public: true });
  // Liste silinince ürün kalır.
  assert.ifError((await a.db.from("lists").delete().eq("id", list)).error);
  assert.equal((await a.db.from("items").select("list_id").eq("id", item).single()).data!.list_id, null);
  const many = Array.from({ length: 31 }, (_, i) => ({ name: `L${i}` }));
  assert.equal((await b.db.from("lists").insert(many)).error?.code, "23514");
});

test("ürün sayfası yalnızca herkese açık bir listedeyse görünür", async () => {
  const { data: product, error } = await admin.from("products")
    .insert({ key: `a.com/${tag}`, url: "https://a.com/1", shop: "a.com", name: "Lamba", price: 100, currency: "TRY" }).select("id").single();
  assert.ifError(error);
  const id = product!.id;
  await admin.from("items").update({ product_id: id }).eq("id", item);
  const open = async (db: SupabaseClient) => (await db.rpc("product_page", { product: id })).data.length;
  const people = async () => (await anon.rpc("product_people", { product: id })).data.map((p: { username: string }) => p.username);
  assert.deepEqual(await people(), [a.username]);
  assert.equal(await open(anon), 1);
  await set(a.db, a.id, { is_public: false });
  assert.deepEqual([await people(), await open(anon), await open(b.db), await open(a.db)], [[], 0, 0, 1]);
  await set(a.db, a.id, { is_public: true });
  denied(await a.db.from("products").select("id"));
  denied(await a.db.from("products").update({ price: 1 }).eq("id", id));
  denied(await a.db.from("items").update({ product_id: id }).eq("id", item));
  await admin.from("products").delete().eq("id", id);
});

test("görünüm yalnızca tanımlı seçenekleri kabul eder", async () => {
  assert.ifError((await set(a.db, a.id, { look_bg: "night", look_accent: "blue", look_font: "mono", look_effect: "wave" })).error);
  assert.equal((await set(a.db, a.id, { look_bg: "url(x)" })).error?.code, "23514");
  for (const [column, values] of Object.entries(LOOK))
    for (const value of values) assert.ifError((await set(a.db, a.id, { [column]: value })).error);
});

test("fotoğraf yalnızca kendi klasörüne yüklenir", async () => {
  const file = new Blob(["x"], { type: "image/jpeg" });
  assert.ok((await b.db.storage.from("avatars").upload(`${a.id}/x.jpg`, file)).error);
  assert.ok((await b.db.storage.from("avatars").upload(`${b.id}/x.svg`, new Blob(["<svg/>"], { type: "image/svg+xml" }))).error);
  assert.ifError((await b.db.storage.from("avatars").upload(`${b.id}/x.jpg`, file)).error);
  assert.ifError((await b.db.storage.from("avatars").remove([`${b.id}/x.jpg`])).error);
});

test("hesap silinince verileri de silinir", async () => {
  const c = await member("ece");
  await admin.from("items").insert({ user_id: c.id, url: "https://a.com/1", shop: "a.com", name: "x" });
  assert.ifError((await admin.auth.admin.deleteUser(c.id)).error);
  users.splice(users.indexOf(c.id), 1);
  assert.equal((await admin.from("items").select("id").eq("user_id", c.id)).data!.length, 0);
});
