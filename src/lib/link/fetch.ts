import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 9000;
const USER_AGENT = "Mozilla/5.0 (compatible; MaywishLinkPreview/1.1; +https://maywish.vercel.app)";

export class LinkError extends Error {
  /** Mağazanın yanıt kodu; yanıt hiç gelmediyse 0. */
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

// Kullanıcının verdiği adres sunucunun iç ağına ulaşamamalı.
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const)
  blocked.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, "ipv4");
  if (family === 6) return publicV6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
  return false;
}

/** Bağlantının gerçekten kurulacağı adresi denetler; ad çözümü sonradan değişse de iç ağa gidilemez. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, result) => {
    const addresses = result as LookupAddress[];
    if (err) return callback(err, "", 0);
    if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address)))
      return callback(new LinkError("blocked address"), "", 0);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export function checkUrl(raw: string, allowPrivate = false): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new LinkError("invalid url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new LinkError("invalid protocol");
  if (url.username || url.password) throw new LinkError("credentials in url");
  url.hash = "";
  if (url.href.length > 2048) throw new LinkError("url too long");
  if (allowPrivate) return url;
  if (url.port) throw new LinkError("custom port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".")) throw new LinkError("blocked address");
  return url;
}

type Cookie = { name: string; value: string; domain: string; exact: boolean };

/** Yalnızca bu okuma sürerken tutulur; bazı mağazalar ilk yanıtta çerez verip aynı sayfaya yönlendirir. */
function keepCookies(jar: Cookie[], res: IncomingMessage, host: string) {
  for (const line of res.headers["set-cookie"] ?? []) {
    const m = /^\s*([^=;\s]+)=([^;\r\n]*)/.exec(line);
    if (!m) continue;
    const wanted = /;\s*domain=\.?([^;\s]+)/i.exec(line)?.[1].toLowerCase();
    if (wanted && host !== wanted && !(wanted.includes(".") && host.endsWith(`.${wanted}`))) continue;
    const cookie = { name: m[1], value: m[2], domain: wanted ?? host, exact: !wanted };
    const old = jar.findIndex((c) => c.name === cookie.name && c.domain === cookie.domain);
    if (old >= 0) jar.splice(old, 1);
    if (jar.length < 40) jar.push(cookie);
  }
}
const cookiesFor = (jar: Cookie[], host: string) =>
  jar.filter((c) => host === c.domain || (!c.exact && host.endsWith(`.${c.domain}`))).map((c) => `${c.name}=${c.value}`).join("; ");

function open(url: URL, allowPrivate: boolean, signal: AbortSignal, accept: string, cookie: string): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(url, {
      signal,
      agent: false,
      lookup: allowPrivate ? undefined : guardedLookup,
      headers: {
        "user-agent": USER_AGENT,
        accept,
        ...(cookie && { cookie }),
        "accept-language": "en;q=0.8,tr;q=0.7",
        "accept-encoding": "gzip, br",
      },
    });
    req.on("response", resolve);
    req.on("error", reject);
    req.end();
  });
}

async function readBytes(res: IncomingMessage): Promise<Buffer> {
  const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
  const unzip = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : encoding === "deflate" ? createInflate() : null;
  if (unzip) res.on("error", (e) => unzip.destroy(e));
  const stream = unzip ? res.pipe(unzip) : res;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    chunks.push(chunk as Buffer);
    if (size >= MAX_BYTES) break;
  }
  res.destroy();
  return Buffer.concat(chunks);
}

async function readText(res: IncomingMessage): Promise<string> {
  const body = await readBytes(res);
  const charset =
    /charset=["']?([\w-]+)/i.exec(String(res.headers["content-type"] ?? ""))?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString("latin1"))?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return body.toString("utf8");
  }
}

/** Kısa linklerin kullandığı sayfa içi yönlendirme. */
const metaRefresh = (html: string) =>
  html.length < 20_000
    ? /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["']\s*[0-3]\s*;\s*url=['"]?([^"'>]+)/i.exec(html)?.[1].replace(/&amp;/g, "&")
    : undefined;

type Kind = { accept: string; type: RegExp };
const HTML: Kind = { accept: "text/html,application/xhtml+xml,*/*;q=0.5", type: /html/i };
const DATA: Kind = { accept: "application/json,text/xml", type: /json|xml/i };
const IMAGE: Kind = { accept: "image/jpeg,image/png", type: /^image\/(jpeg|png)/i };

async function follow(raw: string, kind: Kind, allowPrivate: boolean, timeout: number): Promise<{ url: string; res: IncomingMessage; html?: string }> {
  const signal = AbortSignal.timeout(timeout);
  const jar: Cookie[] = [];
  let url = checkUrl(raw, allowPrivate);
  let retried = false;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: IncomingMessage;
    try {
      res = await open(url, allowPrivate, signal, kind.accept, cookiesFor(jar, url.hostname));
    } catch (e) {
      // Kopan bağlantı bir kez yeniden denenir; engellenen adres denenmez.
      if (retried || signal.aborted || !["ECONNRESET", "EPIPE", "EAI_AGAIN"].includes((e as { code?: string }).code ?? "")) throw e;
      retried = true;
      hop--;
      continue;
    }
    const status = res.statusCode ?? 0;
    keepCookies(jar, res, url.hostname);
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      url = checkUrl(new URL(res.headers.location, url).href, allowPrivate);
      continue;
    }
    if ((status === 502 || status === 504) && !retried) {
      res.destroy();
      retried = true;
      hop--;
      continue;
    }
    if (status !== 200 || !kind.type.test(String(res.headers["content-type"] ?? ""))) {
      res.destroy();
      throw new LinkError(`status ${status}`, status);
    }
    if (kind !== HTML) return { url: url.href, res };
    const html = await readText(res);
    const next = metaRefresh(html);
    if (next) {
      const target = checkUrl(new URL(next, url).href, allowPrivate);
      if (target.href !== url.href) {
        url = target;
        continue;
      }
    }
    return { url: url.href, res, html };
  }
  throw new LinkError("too many redirects");
}

type Options = { allowPrivate?: boolean };
export async function fetchPage(raw: string, { allowPrivate = false }: Options = {}): Promise<{ url: string; html: string }> {
  const { url, html = "" } = await follow(raw, HTML, allowPrivate, TIMEOUT_MS);
  return { url, html };
}
/** JSON veya XML döndüren açık servisler için. */
export async function fetchData(raw: string, { allowPrivate = false }: Options = {}): Promise<string> {
  return readText((await follow(raw, DATA, allowPrivate, TIMEOUT_MS)).res);
}
/** Paylaşım kartına konacak fotoğraf; yalnızca JPEG ve PNG. */
export async function fetchImage(raw: string, { allowPrivate = false }: Options = {}): Promise<string> {
  const { res } = await follow(raw, IMAGE, allowPrivate, 2500);
  const body = await readBytes(res);
  const type = body[0] === 0xff && body[1] === 0xd8 ? "jpeg" : body.subarray(1, 4).toString("latin1") === "PNG" ? "png" : null;
  if (!type || body.length >= MAX_BYTES) throw new LinkError("not an image");
  return `data:image/${type};base64,${body.toString("base64")}`;
}
