import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { collectResponseBody, createPinnedLookup, isBlockedIp, validatePublicHttpUrl } from './secure-http';

describe('secure HTTP validation', () => {
  it('rejects private and link-local IP addresses', () => {
    expect(isBlockedIp('127.0.0.1')).toBe(true);
    expect(isBlockedIp('10.0.0.1')).toBe(true);
    expect(isBlockedIp('169.254.169.254')).toBe(true);
    expect(isBlockedIp('::1')).toBe(true);
    expect(isBlockedIp('::ffff:192.168.1.1')).toBe(true);
    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('192.88.99.1')).toBe(true);
    expect(isBlockedIp('192.0.2.1')).toBe(true);
    expect(isBlockedIp('64:ff9b::7f00:1')).toBe(true);
    expect(isBlockedIp('64:ff9b:1::7f00:1')).toBe(true);
    expect(isBlockedIp('2002:7f00:1::')).toBe(true);
    expect(isBlockedIp('2001:0:7f00:1::')).toBe(true);
    expect(isBlockedIp('::7f00:1')).toBe(true);
    expect(isBlockedIp('::ffff:93.184.216.34')).toBe(false);
    expect(isBlockedIp('2606:4700:4700::1111')).toBe(false);
    expect(isBlockedIp('2001:2::1')).toBe(true);
    expect(isBlockedIp('2001:10::1')).toBe(true);
  });

  it('rejects credentials and non-HTTP protocols', () => {
    expect(() => validatePublicHttpUrl('http://user:pass@example.com/feed')).toThrow();
    expect(() => validatePublicHttpUrl('file:///tmp/feed.xml')).toThrow();
    expect(() => validatePublicHttpUrl('http://localhost/feed')).toThrow();
    expect(() => validatePublicHttpUrl('http://127.0.0.1/feed')).toThrow();
  });

  it('supports Node HTTP lookups that request all addresses', () => {
    const lookup = createPinnedLookup('93.184.216.34', 4);
    const callback = vi.fn();

    lookup('example.com', { all: true }, callback);

    expect(callback).toHaveBeenCalledWith(null, [{ address: '93.184.216.34', family: 4 }]);
  });

  it('rejects a streamed response before the full body is retained', async () => {
    const response = Readable.from([Buffer.alloc(11)]) as unknown as IncomingMessage;
    await expect(collectResponseBody(response, 10)).rejects.toThrow('maximum size');
  });
});
