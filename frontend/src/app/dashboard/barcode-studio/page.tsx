'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import Link from 'next/link';

const TOOLS = [
  {
    href: '/dashboard/barcode-studio/barcode',
    icon: '▦',
    title: 'Barcode Generator',
    description: 'Code 128, EAN/UPC, GS1, Data Matrix, PDF417, Aztec and more — validated input, live preview, PNG/SVG/PDF export.',
  },
  {
    href: '/dashboard/barcode-studio/qr',
    icon: '▩',
    title: 'QR Code Generator',
    description: 'URLs, text, vCard, Wi-Fi, e-mail, SMS, product and order links with error-correction and colour controls.',
  },
  {
    href: '/dashboard/barcode-studio/labels',
    icon: '⬒',
    title: 'Label Designer',
    description: 'Template → information → preview → generate → print. Product, asset, shelf, box and generic labels.',
  },
  {
    href: '/dashboard/barcode-studio/shipping',
    icon: '⬓',
    title: 'Shipping Labels',
    description: 'Generate a 4 × 6 in label from your real WMPC order — no re-typing, no invented tracking numbers.',
  },
  {
    href: '/dashboard/barcode-studio/business-cards',
    icon: '▤',
    title: 'QR Business Cards',
    description: 'Printable cards with a scannable vCard QR code. Vendors can link their verified storefront.',
  },
  {
    href: '/dashboard/barcode-studio/bulk',
    icon: '▦▦',
    title: 'Bulk Generation',
    description: 'CSV import, column mapping, preview, batch barcode jobs with per-row error reports and proof sheets.',
  },
  {
    href: '/dashboard/barcode-studio/library',
    icon: '🗂️',
    title: 'Templates & History',
    description: 'Your saved templates, the built-in library, the industry-standard roadmap and your generation history.',
  },
  {
    href: '/dashboard/barcode-studio/api',
    icon: '🔌',
    title: 'API & Integration',
    description: 'Authenticated REST endpoints for barcode, QR, label and batch generation inside your WMPC session.',
  },
];

function StudioHub() {
  return (
    <StudioShell
      title="Barcode & Label Studio"
      subtitle="Generate barcodes, create QR codes, design and print labels, build shipping labels from real orders, produce QR business cards and run CSV batches — without leaving WMPC."
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TOOLS.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            className="group rounded-lg border border-neutral-200 bg-white p-4 transition hover:border-[#1a4f8b] hover:shadow-sm"
          >
            <div className="mb-2 text-2xl" aria-hidden>
              {tool.icon}
            </div>
            <h2 className="font-semibold text-neutral-900 group-hover:text-[#1a4f8b]">{tool.title}</h2>
            <p className="mt-1 text-sm text-neutral-600">{tool.description}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">Honest coverage note</p>
        <p className="mt-1">
          Barcode and QR generation is fully implemented and round-trip tested against the platform&apos;s scanner engine.
          Industry compliance layouts (VDA, AIAG, OEM GTL, GS1 logistics and similar) are listed in the template library
          as <strong>under development</strong> — they are not rendered until each is implemented from its specification
          and verified. Shipping labels use your real WMPC order data and never claim carrier confirmation.
        </p>
      </div>
    </StudioShell>
  );
}

export default function BarcodeStudioIndexPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <StudioHub />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
