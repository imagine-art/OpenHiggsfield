// Fuobe src/server/remote-fetch.ts, MIT (licenses/fuobe.txt). Only bounded HTTPS
// product pages and pictures, no credentials, test overrides or file writes.
import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import os from "node:os";

export class RemoteFetchError extends Error {}

const v4 = (ip: string): [number,number,number,number] => ip.split(".").map(Number) as [number,number,number,number];

function blockedV4(ip: string): boolean {
  const [a, b, c] = v4(ip);
  return (
    a === 0 || // "this" network
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT (and Alibaba's metadata service)
    (a === 169 && b === 254) || // link-local: cloud metadata endpoints
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 88 && c === 99))) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

/** Expand an IPv6 address to its 8 hextets (handles "::" and an embedded IPv4 tail). */
type Hextets = [number,number,number,number,number,number,number,number];
function hextets(ip: string): Hextets | null {
  let s = ip.toLowerCase().split("%")[0]!;
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (tail) {
    const [a, b, c, d] = v4(tail[1]!);
    s = s.slice(0, -tail[1]!.length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = s.split("::");
  const h = head ? head.split(":") : [];
  const r = rest !== undefined ? (rest ? rest.split(":") : []) : [];
  const fill = rest !== undefined ? 8 - h.length - r.length : 0;
  const all = [...h, ...Array(Math.max(0, fill)).fill("0"), ...r].map((x) => parseInt(x || "0", 16));
  return all.length === 8 && all.every((n) => Number.isFinite(n)) ? all as Hextets : null;
}

const embedded = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

/**
 * The IPv4 addresses an IPv6 address carries inside it: IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d),
 * NAT64 (64:ff9b::/96 and the local-use 64:ff9b:1::/48), 6to4 (2002::/16) and Teredo (2001::/32: its server, and its
 * client with the bits flipped). `wrapped` is true for every form but the mapped one, which a dual-stack socket uses
 * for plain IPv4.
 */
function innerV4(h: Hextets): { v4: string[]; wrapped: boolean } {
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return { v4: [embedded(h[6], h[7])], wrapped: false };
  if (h.slice(0, 6).every((x) => x === 0) && (h[6] !== 0 || h[7] > 1)) return { v4: [embedded(h[6], h[7])], wrapped: true };
  if (h[0] === 0x64 && h[1] === 0xff9b) return { v4: [embedded(h[6], h[7])], wrapped: true };
  if (h[0] === 0x2002) return { v4: [embedded(h[1], h[2])], wrapped: true };
  if (h[0] === 0x2001 && h[1] === 0) return { v4: [embedded(h[2], h[3]), embedded(h[6] ^ 0xffff, h[7] ^ 0xffff)], wrapped: true };
  return { v4: [], wrapped: false };
}

function blockedV6(ip: string): boolean {
  const h = hextets(ip);
  if (!h) return true;
  if (h.slice(0, 7).every((x) => x === 0)) return true; // :: and ::1
  const inner = innerV4(h);
  if (inner.wrapped || (h[0] & 0xe000) !== 0x2000) return true;
  if (h[0] === 0x2001 && (h[1] < 0x200 || h[1] === 0xdb8)) return true;
  return false;
}

/** True for addresses on this machine or its private networks (never fetched for a caller). */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return blockedV4(ip);
  if (net.isIPv6(ip)) return blockedV6(ip);
  return true;
}

/** An address as compared: IPv4 as it is, IPv6 as 8 hextets (no zone). */
const canonical = (ip: string): string => {
  const bare = ip.toLowerCase().split("%")[0]!;
  if (!net.isIPv6(bare)) return bare;
  const h = hextets(bare);
  return h ? h.map((x) => x.toString(16)).join(":") : bare;
};

// Resolve inside the socket lookup and supply only addresses that passed policy.
// Disable connection pooling and repeat the check even for same-site redirects.
export function productPageURL(raw: string, base?: URL) {
  const url = new URL(raw, base);
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      net.isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.') ||
      /(?:^|\.)(localhost|internal|local)\.?$/i.test(url.hostname)) {
    throw new RemoteFetchError('Use a public product link beginning with https://.');
  }
  url.hash = '';
  return url;
}

export async function fetchProduct(raw: string, picture: boolean, stop: AbortSignal) {
  const signal = AbortSignal.any([stop, AbortSignal.timeout(12_000)]);
  const max = picture ? 10_000_000 : 2_000_000;
  let url = productPageURL(raw);
  const self = new Set(Object.values(os.networkInterfaces()).flatMap(list => (list ?? []).map(a => canonical(a.address))));
  const lookup: net.LookupFunction = (hostname, options, cb) => {
    dns.lookup(hostname, { all: true }).then(addresses => {
      if (!addresses.length || addresses.some(a => isPrivateAddress(a.address) || self.has(canonical(a.address)))) {
        cb(new RemoteFetchError('Use a public store page.'), '', 4);
      } else if (options.all) {
        (cb as unknown as (error: null, records: typeof addresses) => void)(null, addresses);
      } else cb(null, addresses[0]!.address, addresses[0]!.family);
    }, error => cb(error, '', 4));
  };
  for (let hop = 0; hop < 5; hop++) {
    const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
      const req = https.get(url, { signal, lookup, agent: false, headers: {
        'User-Agent': 'OpenHiggsfield product reader',
        Accept: picture ? 'image/jpeg, image/png, image/webp, image/avif' : 'text/html',
      } }, resolve);
      req.on('error', reject);
    });
    const status = response.statusCode ?? 0;
    const next = response.headers.location;
    if (status >= 300 && status < 400 && next) {
      response.destroy();
      url = productPageURL(next, url);
      continue;
    }
    const type = response.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ?? '';
    const allowed = picture ? /^image\/(png|jpeg|webp|avif)$/.test(type) : type === 'text/html';
    if (status !== 200 || !allowed || Number(response.headers['content-length']) > max) {
      response.destroy();
      throw new RemoteFetchError('Choose another page or enter the product by hand.');
    }
    let bytes = 0;
    const parts: Buffer[] = [];
    for await (const chunk of response) {
      bytes += chunk.length;
      if (bytes > max) throw new RemoteFetchError('That page or photo is too large.');
      parts.push(chunk);
    }
    return { url: url.href, type, data: Buffer.concat(parts) };
  }
  throw new RemoteFetchError('Use the final address of the product page.');
}
