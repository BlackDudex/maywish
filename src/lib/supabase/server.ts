import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseKey, supabaseUrl } from "../env";

/** Oturumdaki kullanıcının yetkisiyle çalışır; veritabanı kuralları geçerlidir. */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Sayfa çizilirken çerez yazılamaz; yenilemeyi src/proxy.ts yapar.
        }
      },
    },
  });
}

/** Giriş yapmamış ziyaretçinin gördüğü kadarını görür; önbelleğe girebilecek çıktılar için. */
export const supabaseVisitor = () => createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false, autoRefreshToken: false } });

/** Veritabanı kurallarını aşar. Yalnızca kullanıcıyı doğruladıktan sonra, sunucu işlemlerinde kullan. */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY eksik. .env.example dosyasına bak.");
  return createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
