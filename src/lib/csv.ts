export type ImportRow = { url: string; name: string; got: boolean };

/** Tırnaklı alanları tanır; ayraç virgül, noktalı virgül veya sekme olabilir. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
  const mark = ["\t", ";", ","].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const endRow = () => { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === mark) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") endRow();
    else if (c !== "\r") cell += c;
  }
  endRow();
  return rows;
}

const NAMES = {
  url: ["url", "link", "adres", "product url", "product link", "item url", "ürün linki", "urun linki"],
  name: ["name", "title", "item", "item name", "product", "product name", "ad", "adı", "isim", "başlık", "baslik", "ürün", "urun", "ürün adı", "urun adi"],
  got: ["status", "durum", "got", "purchased", "aldım", "aldim", "alındı", "alindi"],
};
const YES = /^(got|purchased|bought|owned|yes|true|1|x|evet|aldım|aldim|alındı|alindi|var)$/;
const isLink = (v: string | undefined): v is string => !!v && /^https?:\/\/\S+$/i.test(v);

/** Fiyat sütunu bilerek okunmaz; fiyat her üründe mağazanın sayfasından gelir. */
export function readImport(text: string): { rows: ImportRow[]; skipped: number } {
  const table = parseCsv(text);
  const head = (table[0] ?? []).map((c) => c.toLocaleLowerCase("tr").replace(/ı̇|i̇/g, "i"));
  const plain = (table[0] ?? []).map((c) => c.toLowerCase());
  const find = (names: string[]) => head.findIndex((h, i) => names.includes(h) || names.includes(plain[i]));
  const titled = !(table[0] ?? []).some(isLink);
  const at = titled ? { url: find(NAMES.url), name: find(NAMES.name), got: find(NAMES.got) } : { url: -1, name: -1, got: -1 };
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const cells of titled ? table.slice(1) : table) {
    const url = isLink(cells[at.url]) ? cells[at.url] : cells.find(isLink);
    if (!url || url.length > 2048 || seen.has(url)) { skipped++; continue; }
    seen.add(url);
    const name = at.name >= 0 ? cells[at.name] : titled ? "" : cells.find((c) => c && !isLink(c) && /\p{L}/u.test(c));
    rows.push({ url, name: (name ?? "").slice(0, 160), got: at.got >= 0 && YES.test((cells[at.got] ?? "").toLocaleLowerCase("tr")) });
  }
  return { rows, skipped };
}
