@AGENTS.md

# Maywish

- Arayüz metinleri `src/i18n/tr.ts` ve `en.ts` içinde durur; ikisini birlikte güncelle.
- Kullanıcı fiyat giremez. Fiyat yalnızca sunucuda `src/lib/link/preview.ts` ile okunur ve `items` tablosuna gizli anahtarla yazılır.
- Tek istisna tarayıcı düğmesi (`src/lib/bookmarklet.ts`): sunucu okuyamazsa üyenin açtığı sayfadan gelen fiyat kullanılır, `price_source = 'browser'` olarak işaretlenir ve başka üyelere önbellekten verilmez. Amazon bu yolun dışındadır.
- Mağazaların bot engelini aşmaya çalışma (sahte tarayıcı kimliği, proxy, kazıma servisi yok).
- Yanlış fiyat, fiyatsızdan kötüdür: `src/lib/link/parse.ts` emin olamadığında `null` döner. Yeni bir mağaza biçimi eklerken gerçek sayfadaki yapıyı `tests/unit.test.ts` içine örnek olarak koy.
- Dışarıdan adres açan her kod `src/lib/link/fetch.ts` içindeki `fetchPage`, `fetchData` veya `fetchImage` üzerinden geçer (iç ağ koruması).
- Yetki veritabanı kurallarındadır. Yeni tabloya RLS ve sütun izni ekle, `tests/db.test.ts` ile sına. Yayındaki migration dosyasını değiştirme, yenisini ekle.
- `supabaseAdmin()` kuralları aşar; yalnızca `requireMember()` sonrasında kullan.
- Ayrılmış kullanıcı adları hem `src/lib/validation.ts` hem migration içinde; yeni bir üst düzey sayfa eklersen ikisine de ekle.
- Depo herkese açık: anahtar ve kişisel veri koyma.
- Örnek ürün fotoğrafları `src/photos` içinde ve CC BY 4.0 lisanslı; sayfa altındaki fotoğraf kaynağı satırını kaldırma. Ürün için çizim veya ikon kullanma.
- `products` tablosu üyelerin ortak kaydıdır: yalnızca sunucunun mağazadan kendi okuduğu bilgi girer (`src/lib/save.ts`), tarayıcıdan gelen girmez.
- Profil görünümü seçenekleri dört yerde aynı kalmalı: `src/lib/look.ts`, `src/app/look.css`, paylaşım kartı ve migration.
- Onay kutulu ayar formlarında `useKeptForm` kullan; `action` özniteliği kayıttan sonra kutuları eski haline döndürür.
