# Maywish

İnsanların istediklerini ve sahip olduklarını tek bir profilde topladığı site.

Şu an çalışanlar: e-posta ile kayıt ve giriş, parola yenileme, profil, ayarlar (fotoğraf, gizlilik, veri indirme, hesap silme) linkten ürün ekleme, listeler, profil görünümü, paylaşım kartı, ortak ürün sayfası, CSV ve Steam istek listesi aktarımı. Ürünün adı, fotoğrafı ve fiyatı mağazanın sayfasından okunur; kullanıcı fiyat yazamaz. Arayüz Türkçe ve İngilizce.

Next.js, TypeScript ve Supabase kullanır.

## Yayına alma

1. Supabase projende **SQL Editor** ekranını aç, `supabase/migrations` klasöründeki dosyaları adlarındaki tarih sırasıyla yapıştırıp çalıştır.
2. [Vercel](https://vercel.com/new) üzerinde bu depoyu içe aktar. Ortam değişkenlerine `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ve `SUPABASE_SECRET_KEY` değerlerini yaz. Sonuncusu gizlidir; başka hiçbir yere yazma.
3. Supabase'de **Authentication > URL Configuration** ekranında Site URL'yi Vercel'in verdiği adres yap, Redirect URLs listesine `https://adresin/**` ekle.
4. Üye almaya başlamadan önce **Authentication** ayarlarında kendi e-posta sunucunu (SMTP) bağla. Supabase'in hazır servisi [yalnızca proje ekibine ve saatte 2 e-posta](https://supabase.com/docs/guides/auth/auth-smtp) gönderir. En kısa parolayı da 8 karakter yap.
5. Google veya Discord ile giriş istersen önce Supabase'de aç, sonra `NEXT_PUBLIC_OAUTH_PROVIDERS` değerini `google,discord` yap. Boşken düğmeler görünmez.

Yeni bir sürümde `supabase/migrations` klasörüne dosya eklendiyse önce o dosyayı SQL Editor'da çalıştır, sonra kodu yayına al. Tersi yapılırsa site açılmaz.

### Satış ortağı linkleri

Awin yayıncı hesabı açılıp mağazalar onay verince Vercel'e `AWIN_PUBLISHER_ID` ve `AWIN_MERCHANTS` (`magaza.com:1234,baska.com:5678`) değerlerini ekle ve yeniden yayınla. O mağazaların linkleri Awin'e çevrilir ve sayfada "Satış ortağı linki" diye işaretlenir. Boşken linkler olduğu gibi kalır.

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

Tarayıcı testleri için `.env.local` içinde `LINK_PREVIEW_ALLOW_PRIVATE=1` ve `STEAM_TEST_URL=http://localhost:4555/steam` olmalı ve bir kez `npx playwright install chromium` çalıştırılmalı.

## Linkten okuma sırası

1. Steam oyunlarında Steam'in kendi veri adresi.
2. Mağaza sayfasındaki ürün etiketleri (schema.org, Open Graph, microdata); küçük yazım hataları düzeltilerek okunur.
3. Etiket yoksa ürün başlığının yanında yazan fiyat. Hangisinin doğru olduğu kesin değilse fiyat boş bırakılır.
4. Mağaza yanıt vermezse son 7 günde sunucunun okuduğu fiyat, okunduğu tarihle.
5. Hiçbiri olmazsa ürün adı linkten çıkarılır, fiyat boş kalır.

## Bilinen sınırlar

- Fiyat, sunucunun bulunduğu ülkeye göre gelir; Steam gibi ülkeye göre fiyat değiştiren mağazalarda üyenin gördüğünden farklı olabilir.
- Bazı mağazalar sitenin sayfalarını okumasını reddeder. Bu ürünler `/items/add` sayfasındaki tarayıcı düğmesiyle eklenir ve "Üyenin tarayıcısından okundu" diye işaretlenir; düğme yoksa fiyatsız eklenir.
- Amazon sayfaları okunmaz; fiyatını göstermek için Amazon'un kendi API'si gerekir.
- Farklı para birimleri birbirine çevrilmez, ayrı ayrı toplanır.
- Steam istek listesi yalnızca profili herkese açık üyelerde okunur; Steam'in belgelenmemiş açık adresleri kullanılır, değişirse aktarım durur.
- Ürün sayfası yalnızca sunucunun kendi okuyabildiği ürünler için açılır.
