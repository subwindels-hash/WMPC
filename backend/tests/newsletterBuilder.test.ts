import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { plainTextFromHtml, renderNewsletter, slugifyNewsletterName } from '../src/services/newsletter.service.js';

const root = path.resolve('..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const design = {
  name: 'Weekly Market News', subject: 'Fresh from WMPC', preheader: 'This week on WMPC',
  blocks: [
    { type: 'hero' as const, heading: 'Hello {{first_name}}', text: 'New products are here', imageUrl: 'https://www.windelslife.com/brand/windels-social-card.png' },
    { type: 'text' as const, heading: 'Marketplace update', text: 'Trusted products and vendor opportunities.' },
    { type: 'button' as const, label: 'Shop now', url: 'https://www.windelslife.com/products' },
    { type: 'footer' as const, text: 'You subscribed to WMPC news.' },
  ],
};

describe('WMPC newsletter email builder', () => {
  it('renders responsive branded HTML with personalization and preference link', () => {
    const html = renderNewsletter(design);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('WINDELS Marketplace Community');
    expect(html).toContain('{{first_name}}');
    expect(html).toContain('{{unsubscribe_url}}');
    expect(html).toContain('width:100%;max-width:600px');
    expect(plainTextFromHtml(html)).toContain('Marketplace update');
  });

  it('escapes content and rejects unsafe image/button protocols', () => {
    const html = renderNewsletter({ ...design, blocks: [
      { type: 'text', text: '<script>alert(1)</script>' },
      { type: 'image', imageUrl: 'javascript:alert(1)', alt: 'bad' },
      { type: 'button', label: '<Buy>', url: 'javascript:alert(1)' },
    ] });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;script&gt;');
  });

  it('creates stable newsletter-only template names', () => {
    expect(slugifyNewsletterName('  Vendor Weekly #4  ')).toBe('newsletter_vendor_weekly_4');
  });

  it('routes every authenticated user to self-service subscribe/unsubscribe', () => {
    const routes = read('backend/src/routes/newsletter.routes.ts');
    expect(routes).toContain("router.use(authenticate)");
    expect(routes).toContain("router.put('/subscription', controller.setSubscription)");
    expect(routes).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
  });

  it('targets only explicit subscribers and supports users, customers and vendors', () => {
    const service = read('backend/src/services/newsletter.service.ts');
    const campaigns = read('backend/src/services/campaign.service.ts');
    expect(service).toContain("notification_preferences: { some: { channel: 'EMAIL', email_enabled: true } }");
    expect(service).toContain("'CUSTOMERS' | 'VENDORS'");
    expect(campaigns).toContain("segment.startsWith('SUBSCRIBED_')");
    expect(campaigns).toContain("SUBSCRIBED_CUSTOMERS");
    expect(campaigns).toContain("SUBSCRIBED_VENDORS");
  });

  it('delivers rendered HTML through the existing retrying notification worker', () => {
    const worker = read('backend/src/queue/notification.worker.ts');
    const queue = read('backend/src/queue/notificationQueue.ts');
    expect(worker).toContain('newsletterHtml');
    expect(worker).toContain('unsubscribe_url');
    expect(worker).toContain('html: newsletterHtml');
    expect(queue).toContain('attempts: 5');
    expect(queue).toContain("type: 'exponential'");
  });

  it('ships the admin builder, live preview, segment counts and profile preference UI', () => {
    const builder = read('frontend/src/app/dashboard/admin/newsletters/page.tsx');
    const profile = read('frontend/src/app/profile/page.tsx');
    expect(builder).toContain('Newsletter Email Builder');
    expect(builder).toContain('srcDoc={preview}');
    expect(builder).toContain("['ALL','CUSTOMERS','VENDORS']");
    expect(builder).toContain('/newsletters/campaigns');
    expect(profile).toContain('/newsletters/subscription');
    expect(profile).toContain('Subscribe by email');
  });
});
