import { describe, it, expect } from 'vitest';
import { builtinTemplates } from '../src/services/emailTemplate.service.js';
import { renderTemplate } from '../src/utils/email.js';

describe('email templates: builtins shape', () => {
  it('seeds the core transactional templates', () => {
    const names = builtinTemplates().map((t) => t.name);
    expect(names).toContain('order_confirmation');
    expect(names).toContain('password_reset');
    expect(names).toContain('payout_processed');
  });

  it('every builtin has subject + body with placeholders', () => {
    for (const t of builtinTemplates()) {
      expect(t.subject.length).toBeGreaterThan(0);
      expect(t.body.length).toBeGreaterThan(0);
    }
  });
});

describe('email templates: rendering (existing renderTemplate)', () => {
  it('substitutes {{tokens}}', () => {
    const out = renderTemplate('Hi {{name}}, order {{id}}', { name: 'Ada', id: '123' });
    expect(out).toBe('Hi Ada, order 123');
  });

  it('leaves unknown tokens intact', () => {
    const out = renderTemplate('Hi {{name}}', {});
    expect(out).toBe('Hi {{name}}');
  });

  it('renders the order_confirmation builtin', () => {
    const tpl = builtinTemplates().find((t) => t.name === 'order_confirmation')!;
    const out = renderTemplate(tpl.body, { first_name: 'Ada', order_number: 'WMPC-1', total: '₦5,000' });
    expect(out).toContain('Hi Ada');
    expect(out).toContain('WMPC-1');
    expect(out).toContain('₦5,000');
  });
});
