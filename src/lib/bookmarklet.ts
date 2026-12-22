/** Yer imi düğmesinin adres parçasında (#) taşıdığı veri: sayfa adresi, ürün etiketleri, seçili metin. */
export type Capture = { url: string; html: string; selection: string };

// Mağazanın sayfasında çalışır; yalnızca ürün etiketlerini ve seçili metni alır, sayfanın geri kalanına dokunmaz.
const SCRIPT = `(()=>{
var q='script[type="application/ld+json"],title,meta[property^="og:"],meta[property^="product:"],meta[name^="twitter:"],[itemprop="price"],[itemprop="priceCurrency"]';
var h='';
document.querySelectorAll(q).forEach(e=>{if(h.length<3e5)h+=e.outerHTML.slice(0,2e5)});
var d='ORIGIN/items/add#'+encodeURIComponent(JSON.stringify({url:location.href,html:h,selection:String(getSelection()).slice(0,100)}));
window.open(d)||(location.href=d);
})()`;

export const bookmarklet = (origin: string) => `javascript:${encodeURIComponent(SCRIPT.replace("ORIGIN", origin))}`;

export function readCapture(hash: string): Capture | null {
  try {
    const v: unknown = JSON.parse(decodeURIComponent(hash.replace(/^#/, "")));
    if (typeof v !== "object" || v === null) return null;
    const { url, html, selection } = v as Record<string, unknown>;
    return typeof url === "string" && typeof html === "string" && typeof selection === "string" ? { url, html, selection } : null;
  } catch {
    return null;
  }
}
