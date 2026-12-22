import { money } from "@/i18n";
import { getI18n } from "@/i18n/server";

const DARK = "#241a18";
const goods = [
  { x: 40, y: 190, scale: 1.75, price: { tr: 12499, en: 349 }, got: false, art: (
    <><path d="M52 72h16l4 22H48z" fill="#4a3d3a" /><rect x="34" y="92" width="52" height="8" rx="3" fill={DARK} /><rect x="2" y="8" width="116" height="68" rx="5" fill={DARK} /><rect x="6" y="12" width="108" height="60" rx="2" fill="#2a8fc4" /><path d="M6 60 34 38l22 16 26-26 32 24v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#17648d" /><circle cx="92" cy="26" r="7" fill="#ffd83d" /><path d="M6 12h40L20 72H8a2 2 0 0 1-2-2z" fill="#fff" opacity=".13" /></>
  ) },
  { x: 350, y: 190, scale: 1.4, price: { tr: 3299, en: 89 }, got: true, art: (
    <><path d="M22 66V50a38 38 0 0 1 76 0v16" fill="none" stroke={DARK} strokeWidth="9" /><path d="M30 34a34 34 0 0 1 30-18" fill="none" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".45" /><rect x="10" y="54" width="25" height="46" rx="11" fill="#d1371c" /><rect x="85" y="54" width="25" height="46" rx="11" fill="#d1371c" /><path d="M27 54h-2a11 11 0 0 1 10 11v24a11 11 0 0 1-10 11zM102 54h-2a11 11 0 0 1 10 11v24a11 11 0 0 1-10 11z" fill="#000" opacity=".2" /></>
  ) },
  { x: 48, y: 430, scale: 1.55, price: { tr: 4150, en: 120 }, got: true, art: (
    <><path d="M8 92C2 80 11 72 8 54q12 5 20-8l14 2q8 16 26 21l30 8q16 4 16 15z" fill="#ffd83d" /><path d="M8 54q12 5 20-8l6 1Q30 68 9 73q1-9-1-19z" fill="#d9a400" /><path d="m44 56 9-7M51 62l9-7M60 67l8-7" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><path d="M22 84q26 0 40-14-10 18-40 18z" fill="#d1371c" /><rect x="4" y="89" width="112" height="11" rx="5" fill="#fff" /><path d="M4 96h112" stroke="#c9bdb8" strokeWidth="2" /></>
  ) },
  { x: 356, y: 430, scale: 1.45, price: { tr: 6900, en: 199 }, got: false, art: (
    <><path d="M44 2h32l4 28H40zM40 72h40l-4 28H44z" fill="#4a3d3a" /><path d="M66 2h10l4 28H68zM68 72h12l-4 28H66z" fill={DARK} /><circle cx="60" cy="51" r="30" fill={DARK} /><circle cx="60" cy="51" r="23" fill="#fff" /><path d="M60 37v14l10 6" fill="none" stroke={DARK} strokeWidth="4" strokeLinecap="round" /><circle cx="60" cy="51" r="3" fill="#d1371c" /></>
  ) },
];

/** Örnek bir liste: rafta ürünler, raftan sarkan fiyat etiketleri. */
export async function Shelf() {
  const { t, lang } = await getI18n();
  const currency = lang === "tr" ? "TRY" : "USD";
  const total = goods.reduce((sum, g) => sum + g.price[lang], 0);
  return (
    <figure className="shelf">
      <svg viewBox="0 0 580 520" aria-hidden>
        {[190, 430].map((y) => (
          <g key={y}><rect className="plank" x="14" y={y} width="552" height="16" rx="3" /><path className="under" d={`M22 ${y + 16}h536l-14 12H36z`} /></g>
        ))}
        {goods.map((g) => {
          const middle = g.x + 60 * g.scale;
          return (
            <g key={g.x + "-" + g.y}>
              <g transform={`translate(${g.x} ${g.y - 100 * g.scale}) scale(${g.scale})`}>{g.art}</g>
              <g transform={`translate(${middle} ${g.y + 8})`}>
                <g className={g.got ? "swing got" : "swing"}>
                  <path d="M0 0v20" stroke={DARK} strokeWidth="2" />
                  <path className="paper" d="M-50 34 0 16l50 18v24a6 6 0 0 1-6 6h-88a6 6 0 0 1-6-6z" />
                  <circle cx="0" cy="27" r="4" fill={DARK} />
                  <text y="54" textAnchor="middle">{money(g.price[lang], currency, lang)}</text>
                </g>
              </g>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span>{t("sample_list")}</span>
        <b>{money(total, currency, lang)}</b>
        <span>{t("sample_got", { got: goods.filter((g) => g.got).length, all: goods.length })}</span>
      </figcaption>
    </figure>
  );
}
