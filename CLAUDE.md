@AGENTS.md

# Maywish

- Arayüz metinleri `src/i18n/tr.ts` ve `en.ts` içinde durur; ikisini birlikte güncelle.
- Kullanıcı fiyat giremez. Fiyat yalnızca sunucuda `src/lib/link/preview.ts` ile okunur ve `items` tablosuna gizli anahtarla yazılır.
- Dışarıdan adres açan her kod `src/lib/link/fetch.ts` içindeki `fetchPage` üzerinden geçer (iç ağ koruması).
- Yetki veritabanı kurallarındadır. Yeni tabloya RLS ve sütun izni ekle, `tests/db.test.ts` ile sına. Yayındaki migration dosyasını değiştirme, yenisini ekle.
- `supabaseAdmin()` kuralları aşar; yalnızca `requireMember()` sonrasında kullan.
- Ayrılmış kullanıcı adları hem `src/lib/validation.ts` hem migration içinde; yeni bir üst düzey sayfa eklersen ikisine de ekle.
- Depo herkese açık: anahtar ve kişisel veri koyma.
