// NEXT_PUBLIC_ değerleri derlemede koda gömülür; bu yüzden adları tek tek yazılmalı.
function need(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} eksik. .env.example dosyasına bak.`);
  return value;
}

export const supabaseUrl = () => need("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseKey = () =>
  need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
/** Yalnızca sunucuda kullan. Vercel'de ayrıca yazmaya gerek yok; yayındaki adresi Vercel verir. */
export function siteUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}

export type OAuthProvider = "google" | "discord";
export const oauthProviders = (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim())
  .filter((p): p is OAuthProvider => p === "google" || p === "discord");
