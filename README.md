# Maywish

İnsanların istediklerini ve sahip olduklarını tek bir profilde topladığı site.

Şu an çalışanlar: e-posta ile kayıt ve giriş, parola yenileme, profil, ayarlar (fotoğraf, gizlilik, veri indirme, hesap silme) ve linkten ürün ekleme. Ürünün adı, fotoğrafı ve fiyatı mağazanın sayfasından okunur; kullanıcı fiyat yazamaz. Arayüz Türkçe ve İngilizce.

Next.js, TypeScript ve Supabase kullanır.

## Yayına alma

1. [supabase.com](https://supabase.com) üzerinde bir proje aç. **SQL Editor** ekranında `supabase/migrations` klasöründeki dosyanın içeriğini çalıştır.
2. **Authentication > URL Configuration** ekranında Site URL'yi sitenin adresi yap, Redirect URLs listesine `https://adresin.com/**` ekle.
3. **Authentication** ayarlarında en kısa parolayı 8 karakter yap ve kendi e-posta sunucunu (SMTP) bağla. Supabase'in hazır e-posta servisi yalnızca proje ekibine gönderir, gerçek üyelere doğrulama e-postası ulaşmaz.
4. [Vercel](https://vercel.com) üzerinde bu depoyu içe aktar ve `.env.example` içindeki değişkenleri ekle. `SUPABASE_SECRET_KEY` gizlidir, hiçbir dosyaya yazma.
5. Google veya Discord ile giriş istersen önce **Authentication > Sign In / Providers** ekranında aç, sonra `NEXT_PUBLIC_OAUTH_PROVIDERS` değerini `google,discord` yap. Boşken düğmeler görünmez.

## Bilgisayarda çalıştırma

Node.js 22 ve Docker gerekir.

```bash
npm install
npx supabase start            # yerel veritabanı; anahtarları ekrana yazar
cp .env.example .env.local    # anahtarları buraya yaz
npm run dev                   # http://localhost:3000
```

Yerelde gönderilen e-postalar http://localhost:54324 adresinde görünür.

## Testler

```bash
npm run lint && npm run typecheck
npm test             # fiyat okuma ve link güvenliği
npm run test:db      # veritabanı izinleri (yerel Supabase açık olmalı)
npm run test:e2e     # tarayıcıda uçtan uca
```

Tarayıcı testleri için `.env.local` içinde `LINK_PREVIEW_ALLOW_PRIVATE=1` olmalı ve bir kez `npx playwright install chromium` çalıştırılmalı.

## Bilinen sınırlar

- Bazı mağazalar otomatik okumayı engeller. Ürün bu durumda fiyatsız eklenir.
- Amazon sayfaları okunmaz; fiyatını göstermek için Amazon'un kendi API'si gerekir.
- Farklı para birimleri birbirine çevrilmez, ayrı ayrı toplanır.
