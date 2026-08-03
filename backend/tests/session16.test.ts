import { describe, it, expect } from 'vitest';
import { renderPrompt } from '../src/services/aiModel.service.js';
import { canAccessDocument } from '../src/services/documentManagement.service.js';

describe('AI model: prompt rendering', () => {
  it('substitutes variables', () => {
    expect(renderPrompt('Hello {{name}}, your order {{id}} is ready', { name: 'Ada', id: '123' }))
      .toBe('Hello Ada, your order 123 is ready');
  });
  it('leaves unknown variables intact', () => {
    expect(renderPrompt('Hi {{name}}', {})).toBe('Hi {{name}}');
  });
  it('handles no variables', () => {
    expect(renderPrompt('Welcome to WMPC', {})).toBe('Welcome to WMPC');
  });
});

describe('document management: access control', () => {
  it('public docs accessible to everyone', () => {
    expect(canAccessDocument('CUSTOMER', 'public')).toBe(true);
    expect(canAccessDocument('VENDOR', 'public')).toBe(true);
  });
  it('internal docs accessible to authenticated users', () => {
    expect(canAccessDocument('CUSTOMER', 'internal')).toBe(true);
  });
  it('confidential docs admin-only', () => {
    expect(canAccessDocument('CUSTOMER', 'confidential')).toBe(false);
    expect(canAccessDocument('ADMIN', 'confidential')).toBe(true);
  });
  it('restricted docs super-admin only', () => {
    expect(canAccessDocument('ADMIN', 'restricted')).toBe(false);
    expect(canAccessDocument('SUPER_ADMIN', 'restricted')).toBe(true);
  });
});
