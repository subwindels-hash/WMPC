#!/usr/bin/env node
/**
 * Seed the Software store demo inventory (idempotent).
 *
 * Creates DIGITAL software listings under the "Digital Products & Software"
 * department (root slug `digital-products`) so /software has buyable stock on
 * a fresh environment. Every row is stamped is_demo=true and clearly labelled
 * as sample data; re-running skips slugs that already exist, so vendor edits
 * are never overwritten.
 *
 * Usage: npm run db:seed:software   (requires DATABASE_URL / .env)
 */
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { withTenantContext } from '../src/config/database.js';
import { catalogPlatformContext } from '../src/services/storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

const DEMO_FILE = '/demo-downloads/fashion-design-sample.pdf';

const SOFTWARE = [
  {
    slug: 'nimbus-business-suite',
    name: 'Nimbus Business Suite',
    categorySlug: 'digital-products--business-software',
    price: 75000,
    image: '/images/software/business-suite.jpg',
    subtitle: 'All-in-one operations suite for small teams',
    shortDescription: 'Run invoicing, inventory, HR and reporting from one desktop suite.',
    description: 'Nimbus Business Suite bundles the day-to-day tools a small business needs — invoicing, inventory, staff records and management reporting — in a single licensed desktop application. One license covers one workstation with free minor-version updates for a year. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'naija-books-accounting',
    name: 'Naija Books Accounting',
    categorySlug: 'digital-products--accounting-software',
    price: 45000,
    image: '/images/software/accounting-suite.jpg',
    subtitle: 'VAT-ready accounting for Nigerian businesses',
    shortDescription: 'Double-entry bookkeeping, VAT returns and payroll in one licence.',
    description: 'Naija Books Accounting is a double-entry bookkeeping package built for Nigerian SMEs: VAT-ready invoicing, bank reconciliation, payroll and year-end reports, with data export to your accountant. Includes a single-business licence and one year of updates. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'connectcrm-suite',
    name: 'ConnectCRM Suite',
    categorySlug: 'digital-products--crm-software',
    price: 60000,
    image: '/images/software/crm-suite.jpg',
    subtitle: 'Pipeline, contacts and support in one place',
    shortDescription: 'Track leads, deals and customer support with a team licence.',
    description: 'ConnectCRM Suite keeps leads, deals, quotes and support tickets in one shared pipeline, with email sync, task reminders and pipeline reporting. The team licence covers up to five users on one deployment. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'shieldguard-antivirus',
    name: 'ShieldGuard Antivirus',
    categorySlug: 'digital-products--antivirus-security-software',
    price: 25000,
    image: '/images/software/antivirus-shield.jpg',
    subtitle: 'One-year protection for one device',
    shortDescription: 'Real-time malware, ransomware and phishing protection licence key.',
    description: 'ShieldGuard Antivirus provides real-time malware and ransomware scanning, phishing protection and automatic definition updates under a one-year, one-device licence. The licence key is delivered to your WMPC account after payment and can be verified publicly. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'pixelforge-design-studio',
    name: 'PixelForge Design Studio',
    categorySlug: 'digital-products--design-software',
    price: 55000,
    image: '/images/software/design-studio.jpg',
    subtitle: 'Vector and raster design in one licence',
    shortDescription: 'Illustration, photo editing and layout tools for creators.',
    description: 'PixelForge Design Studio combines vector illustration, photo editing and page layout in one application, with format-compatible export for print and web. The perpetual licence covers two installations. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'codecraft-ide-license',
    name: 'CodeCraft IDE License',
    categorySlug: 'digital-products--development-tools',
    price: 40000,
    image: '/images/software/dev-tools-ide.jpg',
    subtitle: 'Professional editor licence, one developer',
    shortDescription: 'Full-featured code editor with debugging and version control.',
    description: 'CodeCraft IDE License unlocks the full professional editor: intelligent code completion, integrated debugger, terminal and version-control tooling for one developer seat, including one year of feature updates. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'swifthost-web-hosting',
    name: 'SwiftHost Web Hosting',
    categorySlug: 'digital-products--web-hosting',
    price: 18000,
    image: '/images/software/web-hosting.jpg',
    subtitle: 'One-year shared hosting plan',
    shortDescription: 'Managed hosting with SSL and daily backups for one site.',
    description: 'SwiftHost Web Hosting is a one-year managed hosting plan for a single website: SSD storage, free SSL, daily backups and a web-based control panel. Activation details are delivered after purchase. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
  {
    slug: 'focusflow-productivity-suite',
    name: 'FocusFlow Productivity Suite',
    categorySlug: 'digital-products--productivity-software',
    price: 20000,
    image: '/images/software/productivity-suite.jpg',
    subtitle: 'Tasks, calendar and notes for teams',
    shortDescription: 'Plan projects, share calendars and keep notes in one licence.',
    description: 'FocusFlow Productivity Suite brings task boards, shared calendars and collaborative notes into one desktop and mobile workspace. The licence covers three users with sync across devices. This is a WMPC demonstration listing: contents, pricing and availability are sample data and must be confirmed by the vendor before a live sale.',
  },
];

function demoFileSize() {
  try {
    return statSync(resolve(process.cwd(), '../frontend/public/demo-downloads', DEMO_FILE.replace('/demo-downloads/', ''))).size;
  } catch {
    return null;
  }
}

async function main() {
  const report = { created: 0, skipped: 0, missingCategories: [], fileSizeBytes: demoFileSize() };
  await withTenantContext(catalogPlatformContext(), async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { slug: 'wmpc' } });
    if (!tenant) throw new Error('Default tenant missing — run `npm run db:seed` first.');
    const vendor = await tx.user.findUnique({ where: { email: 'vendor@windels.com' } });
    if (!vendor) throw new Error('Demo vendor (vendor@windels.com) missing — run `npm run db:seed` first.');

    for (const entry of SOFTWARE) {
      const category = await tx.productCategory.findUnique({ where: { slug: entry.categorySlug } });
      if (!category) {
        report.missingCategories.push(entry.categorySlug);
        continue;
      }
      const existing = await tx.product.findUnique({ where: { slug: entry.slug }, select: { id: true } });
      if (existing) {
        report.skipped += 1;
        continue;
      }
      const product = await tx.product.create({
        data: {
          tenant_id: tenant.id,
          vendor_id: vendor.id,
          category_id: category.id,
          name: entry.name,
          slug: entry.slug,
          subtitle: entry.subtitle,
          short_description: entry.shortDescription,
          description: entry.description,
          price: entry.price,
          currency: 'NGN',
          status: 'ACTIVE',
          stock: 100,
          product_type: 'DIGITAL',
          is_demo: true,
          published_at: new Date(),
          tags: ['software', 'demo'],
          images: { alt: entry.name, demo: true, images: [entry.image] },
        },
      });
      await tx.digitalProduct.upsert({
        where: { product_id: product.id },
        update: {},
        create: {
          tenant_id: tenant.id,
          product_id: product.id,
          file_url: DEMO_FILE,
          file_size_bytes: report.fileSizeBytes,
          content_type: 'application/pdf',
          license_enabled: true,
          managed_licensing: false,
          max_downloads: null,
          expiry_days: null,
        },
      });
      await tx.productMedia.upsert({
        where: { product_id_url: { product_id: product.id, url: entry.image } },
        update: {},
        create: {
          product_id: product.id,
          tenant_id: tenant.id,
          url: entry.image,
          alt: `${entry.name} — illustrative demo product image`,
          position: 0,
          is_primary: true,
        },
      });
      report.created += 1;
    }
  });
  await prisma.$disconnect();
  console.log(`💾 Software store seed — created: ${report.created}, skipped (already present): ${report.skipped}`);
  if (report.missingCategories.length) {
    console.warn(`⚠️  Categories not found (run npm run db:seed): ${report.missingCategories.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('❌ Software store seed failed:', error);
  process.exit(1);
});
