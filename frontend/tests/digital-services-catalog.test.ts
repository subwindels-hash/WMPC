import { describe, expect, it } from 'vitest';
import { findService, groups } from '../src/components/digital-services/catalog';

describe('digital services discovery', () => {
  it('has unique routes for every requested service', () => {
    const slugs = groups.flatMap(group => group.items.map(item => item[0]));
    expect(slugs).toHaveLength(22);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(findService(slug)?.[0]).toBe(slug);
  });
  it('does not resolve unknown services', () => {
    expect(findService('not-a-service')).toBeUndefined();
  });
});
