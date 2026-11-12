import { describe, expect, it } from 'vitest';
import {
  DISABLED_GOOGLE_ANALYTICS_CONFIG,
  isValidGtmContainerId,
  isValidMeasurementId,
  isValidPropertyId,
  normalizeGoogleAnalyticsConfig,
} from '@/lib/analytics/config';
import { ANALYTICS_CONSENT_NOTICE_VERSION } from '@/lib/analytics/noticeVersion';

// ---------------------------------------------------------------------------
// Google Analytics — the public configuration a browser acts on. Anything
// that is not an explicit, well-formed "on" is "off": these values end up in
// the address of a third-party script.
// ---------------------------------------------------------------------------

const ON = { enabled: true, measurementId: 'G-TEST123456', gtmContainerId: null, consentVersion: ANALYTICS_CONSENT_NOTICE_VERSION };

describe('identifiers', () => {
  it.each(['G-TEST123456', 'G-ABC123', 'G-12345678901234567890'])('accepts the Measurement ID %s', (value) => {
    expect(isValidMeasurementId(value)).toBe(true);
  });

  it.each([
    '', 'G-', 'G-ABC12', 'G-123456789012345678901', 'g-test123456', 'G-test123456', 'UA-12345-1', 'AW-123456789', 'GTM-TEST123', 'G-TEST 123',
    ' G-TEST123456', 'G-TEST123456 ', 'G-TEST123456\n', 'G-TEST1234&l=x', 'G-TEST123/../x', '<script>', null, undefined, 123456, {}, ['G-TEST123456'],
  ])('refuses %j as a Measurement ID', (value) => {
    expect(isValidMeasurementId(value)).toBe(false);
  });

  it.each(['GTM-TEST', 'GTM-TEST123', 'GTM-ABCDEFGH1234'])('accepts the container %s', (value) => {
    expect(isValidGtmContainerId(value)).toBe(true);
  });

  it.each(['', 'GTM-', 'GTM-ABC', 'GTM-ABCDEFGH12345', 'gtm-test123', 'GTM-test123', 'G-TEST123456', 'GTM-<x>', 'GTM-TEST&l=dataLayer2', 'GTM-TEST\n', null, undefined, 5, ['GTM-TEST123'], { toString: () => 'GTM-TEST123' }])(
    'refuses %j as a container',
    (value) => {
      expect(isValidGtmContainerId(value)).toBe(false);
    },
  );

  it.each(['123456', '123456789', '123456789012345'])('accepts the property ID %s', (value) => {
    expect(isValidPropertyId(value)).toBe(true);
  });

  it.each(['', '12345', '1234567890123456', 'properties/123456789', 'G-TEST123456', '123 456 789', '123456789\n', '12345678a', null, undefined, 123456789])(
    'refuses %j as a property ID',
    (value) => {
      expect(isValidPropertyId(value)).toBe(false);
    },
  );
});

describe('the configuration', () => {
  it('"off" cannot be changed by the code that reads it', () => {
    expect(DISABLED_GOOGLE_ANALYTICS_CONFIG).toEqual({ enabled: false, measurementId: '', gtmContainerId: null });
    expect(Object.isFrozen(DISABLED_GOOGLE_ANALYTICS_CONFIG)).toBe(true);
  });

  it('an explicit, well-formed "on" is on — with exactly the fields a browser needs', () => {
    expect(normalizeGoogleAnalyticsConfig({ ...ON, propertyId: '123456789', serviceAccountEmail: 'reader@project.iam.gserviceaccount.com', debug: true })).toEqual({
      enabled: true, measurementId: 'G-TEST123456', gtmContainerId: null,
    });
    expect(normalizeGoogleAnalyticsConfig({ ...ON, gtmContainerId: 'GTM-TEST123' })).toEqual({ enabled: true, measurementId: 'G-TEST123456', gtmContainerId: 'GTM-TEST123' });
  });

  it.each([
    ['empty', { ...ON, gtmContainerId: '' }],
    ['null', { ...ON, gtmContainerId: null }],
    ['left out', { enabled: true, measurementId: 'G-TEST123456', consentVersion: 1 }],
  ])('a container that is %s means "no container" — it is still on', (_label, raw) => {
    expect(normalizeGoogleAnalyticsConfig(raw)).toEqual({ enabled: true, measurementId: 'G-TEST123456', gtmContainerId: null });
  });

  it.each([
    ['nothing', null],
    ['nothing at all', undefined],
    ['text', 'enabled'],
    ['a list', [ON]],
    ['an explicit off', { ...ON, enabled: false }],
    ['enabled as text', { ...ON, enabled: 'true' }],
    ['enabled as a number', { ...ON, enabled: 1 }],
    ['no enabled field', { measurementId: ON.measurementId, consentVersion: 1 }],
    ['no Measurement ID', { enabled: true, consentVersion: 1 }],
    ['an old Universal Analytics id', { ...ON, measurementId: 'UA-12345-1' }],
    ['a Measurement ID with markup', { ...ON, measurementId: 'G-TEST123"><script>' }],
    ['a malformed container', { ...ON, gtmContainerId: 'GTM-<x>' }],
    ['a container that is a number', { ...ON, gtmContainerId: 5 }],
    ['no consent notice version', { enabled: true, measurementId: ON.measurementId }],
    ['a consent notice version of zero', { ...ON, consentVersion: 0 }],
    ['a fractional consent notice version', { ...ON, consentVersion: 1.5 }],
    ['a consent notice version as text', { ...ON, consentVersion: '1' }],
    ['a consent notice newer than this build shows', { ...ON, consentVersion: ANALYTICS_CONSENT_NOTICE_VERSION + 1 }],
  ])('%s is off', (_label, raw) => {
    expect(normalizeGoogleAnalyticsConfig(raw)).toBe(DISABLED_GOOGLE_ANALYTICS_CONFIG);
  });
});
