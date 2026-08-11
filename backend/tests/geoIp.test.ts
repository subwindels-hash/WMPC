import { describe, it, expect } from 'vitest';
import { isPrivateIp, ipPrivacyHash } from '../src/services/geoIp.service.js';

describe('Geo-IP detection', () => {
  it('detects private and loopback IPs', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });

  it('creates stable privacy hashes without exposing raw IP', () => {
    const a = ipPrivacyHash('203.0.113.10');
    const b = ipPrivacyHash('203.0.113.10');
    expect(a).toMatch(/^[a-f0-9]{32}$/);
    expect(a).toBe(b);
    expect(a).not.toContain('203.0.113.10');
  });
});
