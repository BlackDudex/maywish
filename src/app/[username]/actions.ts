"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import type { Key } from "@/i18n";
import { requireMember } from "@/lib/auth";
import type { Capture } from "@/lib/bookmarklet";
import { createBrowserPreview, createPreview, getPreview, type Preview } from "@/lib/link/preview";
import { attachProduct, saveItem, today } from "@/lib/save";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { itemName, listName } from "@/lib/validation";

type Result = { error?: Key };
const id = z.uuid();
const listRef = z.uuid().nullable();

export async function previewLink(url: string): Promise<{ preview?: Preview; error?: Key }> {
  const member = await requireMember();
  if (typeof url !== "string" || url.length > 2048) return { error: "err_link" };
  const result = await createPreview(member.id, url);
  if (result === "invalid") return { error: "err_link" };
  if (result === "limit") return { error: "err_link_limit" };
  return { preview: result };
}

const capture = z.object({ url: z.string().max(2048), html: z.string().max(600_000), selection: z.string().max(100) });

export async function previewCapture(input: Capture): Promise<{ preview?: Preview; error?: Key }> {
  const member = await requireMember();
  const parsed = capture.safeParse(input);
  if (!parsed.success) return { error: "err_link" };
  const result = await createBrowserPreview(member.id, parsed.data);
  if (result === "invalid") return { error: "err_link" };
  if (result === "limit") return { error: "err_link_limit" };
  return { preview: result };
}

/** Fiyat bu istekten alınmaz; sunucunun kaydettiği önizlemeden okunur. */
export async function addItem(input: { previewId: string; name: string; got: boolean; listId: string | null }): Promise<Result> {
  const member = await requireMember();
  const name = itemName.safeParse(input.name);
  if (!name.success) return { error: "err_item_name" };
  const list = listRef.safeParse(input.listId);
  const preview = id.safeParse(input.previewId).success ? await getPreview(member.id, input.previewId) : null;
  if (!preview) return { error: "err_preview_gone" };
  if (!list.success || !(await saveItem(member.id, preview, { name: name.data, got: input.got === true, listId: list.data }))) return { error: "err_generic" };
  refresh();
  return {};
}

/** Ürünü başka bir listeye taşır; listenin üyeye ait olduğunu veritabanı denetler. */
export async function moveItem(itemId: string, listId: string | null): Promise<Result> {
  await requireMember();
  if (!id.safeParse(itemId).success || !listRef.safeParse(listId).success) return { error: "err_generic" };
  const { error } = await (await supabaseServer()).from("items").update({ list_id: listId }).eq("id", itemId);
  if (error) return { error: "err_generic" };
  refresh();
  return {};
}

/** listId boşsa yeni liste açar. */
export async function saveList(listId: string | null, input: { name: string; isPublic: boolean }): Promise<Result & { id?: string }> {
  await requireMember();
  const name = listName.safeParse(input.name);
  if (!name.success) return { error: "err_list_name" };
  if (!listRef.safeParse(listId).success) return { error: "err_generic" };
  const lists = (await supabaseServer()).from("lists");
  const values = { name: name.data, is_public: input.isPublic === true };
  const { data, error } = await (listId ? lists.update(values).eq("id", listId) : lists.insert(values)).select("id").single<{ id: string }>();
  if (error) return { error: error.code === "23514" ? "err_list_limit" : "err_generic" };
  refresh();
  return { id: data.id };
}

/** Listedeki ürünler silinmez, listesiz kalır. Gizli listenin ürünleri böylece görünür olacağı için arayüz önce uyarır. */
export async function removeList(listId: string): Promise<Result> {
  await requireMember();
  if (!id.safeParse(listId).success) return { error: "err_generic" };
  const { error } = await (await supabaseServer()).from("lists").delete().eq("id", listId);
  if (error) return { error: "err_generic" };
  refresh();
  return {};
}

export async function setGot(itemId: string, got: boolean): Promise<Result> {
  await requireMember();
  if (!id.safeParse(itemId).success) return { error: "err_generic" };
  const { error } = await (await supabaseServer())
    .from("items").update(got === true ? { status: "got", got_at: today() } : { status: "want", got_at: null }).eq("id", itemId);
  if (error) return { error: "err_generic" };
  refresh();
  return {};
}

export async function removeItem(itemId: string): Promise<Result> {
  await requireMember();
  if (!id.safeParse(itemId).success) return { error: "err_generic" };
  const { error } = await (await supabaseServer()).from("items").delete().eq("id", itemId);
  if (error) return { error: "err_generic" };
  refresh();
  return {};
}

export async function refreshPrice(itemId: string): Promise<Result> {
  const member = await requireMember();
  if (!id.safeParse(itemId).success) return { error: "err_generic" };
  // Veritabanı kuralı, başkasının ürününü burada görünmez kılar.
  const { data: item } = await (await supabaseServer()).from("items").select("url").eq("id", itemId).eq("user_id", member.id).maybeSingle();
  if (!item) return { error: "err_generic" };
  const preview = await createPreview(member.id, item.url, true);
  if (preview === "limit") return { error: "err_link_limit" };
  if (preview === "invalid" || preview.price === null || !preview.currency) return { error: "err_price_refresh" };
  const product = await attachProduct(preview);
  const { error } = await supabaseAdmin()
    .from("items")
    .update({ ...(product && { product_id: product }), price: preview.price, currency: preview.currency, price_checked_at: preview.fetched_at, price_source: "server" })
    .eq("id", itemId).eq("user_id", member.id);
  if (error) return { error: "err_generic" };
  refresh();
  return {};
}
