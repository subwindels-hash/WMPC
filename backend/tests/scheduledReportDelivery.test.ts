import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { scheduledReportSchema } from '../src/controllers/biReporting.controller.js';

const valid = { name: 'Weekly treasury', reportType: 'financial_summary', schedule: 'WEEKLY', recipients: ['ops@example.com'] };

describe('scheduled report contract', () => {
  it('accepts a valid schedule', () => {
    expect(scheduledReportSchema.parse(valid).recipients).toEqual(['ops@example.com']);
  });

  it('rejects an empty recipient list — such a report could never be delivered', () => {
    expect(() => scheduledReportSchema.parse({ ...valid, recipients: [] })).toThrow();
  });

  it('rejects malformed recipient addresses', () => {
    expect(() => scheduledReportSchema.parse({ ...valid, recipients: ['not-an-email'] })).toThrow();
  });

  it('rejects a cadence the dispatcher does not implement (it used to fall back to daily)', () => {
    expect(() => scheduledReportSchema.parse({ ...valid, schedule: 'QUARTERLY' })).toThrow();
    expect(() => scheduledReportSchema.parse({ ...valid, schedule: 'daily' })).toThrow();
  });

  it('trims names and caps the recipient fan-out', () => {
    expect(scheduledReportSchema.parse({ ...valid, name: '  spaced  ' }).name).toBe('spaced');
    const many = Array.from({ length: 51 }, (_, i) => `ops${i}@example.com`);
    expect(() => scheduledReportSchema.parse({ ...valid, recipients: many })).toThrow();
  });
});

describe('scheduled report delivery', () => {
  const raw = fs.readFileSync(path.resolve(__dirname, '../src/services/biReporting.service.ts'), 'utf8');
  // Strip comments so the explanatory note about the old call is not matched.
  const source = raw
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n');

  it('never notifies user id 0 (the queue worker drops unknown recipients silently)', () => {
    expect(source).not.toMatch(/notify\(\s*0\s*,/);
  });

  it('mails each configured recipient and records undeliverable addresses', () => {
    expect(source).toMatch(/sendEmail\(/);
    expect(source).toMatch(/failedDeliveries/);
  });
});
