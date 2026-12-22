"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import type { Key } from "@/i18n";
import { requireMember } from "@/lib/auth";
import { createPreview } from "@/lib/link/preview";
import { saveItem } from "@/lib/save";
import { supabaseServer } from "@/lib/supabase/server";

/** Ürünü üyenin listesine ekler; fiyat mağazadan yeniden okunur. */
export async function addProduct(id: string): Promise<{ error?: Key }> {
  const member = await requireMember();
  if (!z.uuid().safeParse(id).success) return { error: "err_generic" };
  const supabase = await supabaseServer();
  const [{ data: product }, { data: own }] = await Promise.all([
    supabase.rpc("product_page", { product: id }).maybeSingle<{ url: string; name: string; image_url: string | null }>(),
    supabase.from("items").select("id").eq("user_id", member.id).eq("product_id", id).limit(1),
  ]);
  if (!product) return { error: "err_generic" };
  if (!own?.length) {
    const preview = await createPreview(member.id, product.url);
    if (preview === "limit") return { error: "err_link_limit" };
    if (preview === "invalid") return { error: "err_link" };
    // Mağaza şu anda okunamıyorsa ad ve fotoğraf ortak kayıttan gelir, fiyat boş kalır.
    const known = preview.status === "ok" || preview.status === "partial" ? preview.name : null;
    const read = { ...preview, name: known ?? product.name, image_url: preview.image_url ?? product.image_url };
    if (!(await saveItem(member.id, read, { name: read.name, got: false, listId: null }, id))) return { error: "err_generic" };
  }
  refresh();
  return {};
}
