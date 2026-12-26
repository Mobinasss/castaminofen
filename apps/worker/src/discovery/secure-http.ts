import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';

export interface SafeHttpOptions {
  timeoutMs?: number;
  maxResponseBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
}

export interface SafeHttpResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

const blockedIpv4 = (address: string): boolean => {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  const c = parts[2] ?? 0;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) ||
    (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) || (a === 192 && b === 31 && c === 196) ||
    (a === 192 && b === 175 && c === 48) || (a === 192 && b === 52 && c === 193) ||
    (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) || a >= 224;
};

const ipv6ToBigInt = (address: string): bigint | null => {
  let normalized = address.toLowerCase();
  const dottedTail = normalized.match(/(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (dottedTail) {
    const parts = dottedTail.split('.').map(Number);
    if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
    const value = (parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!;
    const hex = (value >>> 0).toString(16).padStart(8, '0');
    normalized = normalized.slice(0, normalized.length - dottedTail.length) + `${hex.slice(0, 4)}:${hex.slice(4)}`;
  }
  const separator = normalized.indexOf('::');
  const left = separator === -1 ? normalized : normalized.slice(0, separator);
  const right = separator === -1 ? '' : normalized.slice(separator + 2);
  const leftGroups = left ? left.split(':') : [];
  const rightGroups = right ? right.split(':') : [];
  if (leftGroups.some((group) => !/^[0-9a-f]{1,4}$/.test(group)) ||
      rightGroups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  const missing = separator === -1 ? 0 : 8 - leftGroups.length - rightGroups.length;
  if (missing < 0 || (separator === -1 && leftGroups.length !== 8) || (separator !== -1 && missing === 0)) return null;
  const groups = separator === -1
    ? leftGroups
    : [...leftGroups, ...Array.from({ length: missing }, () => '0'), ...rightGroups];
  if (groups.length !== 8) return null;
  return groups.reduce((value, group) => (value << 16n) + BigInt(`0x${group}`), 0n);
};

const prefixMatches = (value: bigint, prefix: bigint, bits: number): boolean =>
  (value >> BigInt(128 - bits)) === prefix;

const ipv4FromLowBits = (value: bigint): string => {
  const low = value & 0xffffffffn;
  return `${Number((low >> 24n) & 255n)}.${Number((low >> 16n) & 255n)}.${Number((low >> 8n) & 255n)}.${Number(low & 255n)}`;
};

export function isBlockedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return blockedIpv4(address);
  if (version !== 6) return true;
  const normalized = address.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  const value = ipv6ToBigInt(normalized);
  if (value === null) return true;
  if (prefixMatches(value, 0x0064ff9b0000000000000000n, 96) ||
      prefixMatches(value, 0x0064ff9b0001n, 48) ||
      prefixMatches(value, 0x2002n, 16) ||
      prefixMatches(value, 0x20010000n, 32) ||
      prefixMatches(value, 0x200100020000n, 48) ||
      prefixMatches(value, 0x2001001n, 28) ||
      prefixMatches(value, 0x2001002n, 28) ||
      (value >> 32n) === 0n ||
      prefixMatches(value, 0x7en, 7) ||
      prefixMatches(value, 0x3fan, 10) ||
      prefixMatches(value, 0x3fbn, 10) ||
      prefixMatches(value, 0xffn, 8) ||
      prefixMatches(value, 0x20010db8n, 32)) return true;
  if (prefixMatches(value, 0x00000000000000000000ffffn, 96)) return blockedIpv4(ipv4FromLowBits(value));
  return false;
}

export function validatePublicHttpUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Invalid URL');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('URL must use HTTP(S) without credentials');
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') ||
      hostname.endsWith('.internal') || hostname === 'metadata.google.internal' ||
      hostname === 'metadata.aws.internal' || hostname === 'instance-data') {
    throw new Error('URL hostname is blocked');
  }
  const directVersion = isIP(hostname);
  if (directVersion && isBlockedIp(hostname)) throw new Error('URL resolves to a blocked IP address');
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  if (!['80', '443'].includes(port)) throw new Error('URL port is not allowed');
  return url;
}

async function resolveAndValidate(hostname: string): Promise<{ address: string; family: 4 | 6 }> {
  const normalizedHostname = hostname.replace(/^\[|\]$/g, '');
  const directVersion = isIP(normalizedHostname);
  if (directVersion) {
    if (isBlockedIp(normalizedHostname)) throw new Error('URL resolves to a blocked IP address');
    return { address: normalizedHostname, family: directVersion === 6 ? 6 : 4 };
  }
  const addresses = await new Promise<dns.LookupAddress[]>((resolve, reject) => {
    dns.lookup(normalizedHostname, { all: true, verbatim: true }, (error, result) => error ? reject(error) : resolve(result));
  });
  const safe = addresses.find((item) => !isBlockedIp(item.address));
  if (!safe) throw new Error('URL resolves to a blocked IP address');
  return { address: safe.address, family: safe.family === 6 ? 6 : 4 };
}

export function createPinnedLookup(address: string, family: 4 | 6): NonNullable<http.RequestOptions['lookup']> {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address, family }]);
      return;
    }
    callback(null, address, family);
  };
}

function requestOnce(url: URL, options: SafeHttpOptions): Promise<SafeHttpResponse> {
  return new Promise((resolve, reject) => {
    void resolveAndValidate(url.hostname).then(({ address, family }) => {
      const timeoutMs = Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
        ? options.timeoutMs!
        : 20_000;
      const maxBytes = Number.isFinite(options.maxResponseBytes) && (options.maxResponseBytes ?? 0) > 0
        ? options.maxResponseBytes!
        : 20 * 1024 * 1024;
      const hostname = url.hostname.replace(/^\[|\]$/g, '');
      const headers = { ...options.headers, 'accept-encoding': 'identity', host: url.host };
      const requestOptions: http.RequestOptions = {
        protocol: url.protocol,
        hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        method: 'GET',
        path: `${url.pathname}${url.search}`,
        headers,
        lookup: createPinnedLookup(address, family)
      };
      if (url.protocol === 'https:') {
        (requestOptions as https.RequestOptions).servername = hostname;
      }
      const request = url.protocol === 'https:' ? https.request(requestOptions, onResponse) : http.request(requestOptions, onResponse);
      const timer = setTimeout(() => request.destroy(new Error('HTTP request timed out')), timeoutMs);
      request.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      request.end();

      function onResponse(response: http.IncomingMessage): void {
        const contentLength = Number(response.headers['content-length']);
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          response.destroy(new Error('HTTP response exceeds maximum size'));
          return;
        }
        collectResponseBody(response, maxBytes).then((body) => {
          clearTimeout(timer);
          const responseHeaders: Record<string, string> = {};
          for (const [key, value] of Object.entries(response.headers)) {
            if (typeof value === 'string') responseHeaders[key] = value;
            else if (Array.isArray(value)) responseHeaders[key] = value.join(', ');
          }
          resolve({
            url: url.toString(),
            status: response.statusCode ?? 0,
            headers: responseHeaders,
            body
          });
        }).catch((error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error('HTTP response failed'));
        });
      }
    }).catch(reject);
  });
}

export function collectResponseBody(response: http.IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    response.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > maxBytes) {
        response.destroy(new Error('HTTP response exceeds maximum size'));
        return;
      }
      chunks.push(buffer);
    });
    response.once('end', () => resolve(Buffer.concat(chunks)));
    response.once('error', reject);
  });
}

export async function safeHttpFetch(initialUrl: string, options: SafeHttpOptions = {}): Promise<SafeHttpResponse> {
  let current = validatePublicHttpUrl(initialUrl);
  const maxRedirects = Number.isInteger(options.maxRedirects) && (options.maxRedirects ?? -1) >= 0
    ? options.maxRedirects!
    : 5;
  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    const response = await requestOnce(current, options);
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    if (redirectCount === maxRedirects) throw new Error('HTTP redirect limit exceeded');
    const location = response.headers.location;
    if (!location) throw new Error('Redirect response missing Location');
    current = validatePublicHttpUrl(new URL(location, current).toString());
  }
  throw new Error('HTTP redirect limit exceeded');
}
