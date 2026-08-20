import Link from 'next/link';
import { notFound } from 'next/navigation';
import catalogJson from '../../../lib/docs-catalog.json';
import { allEntries, type DocsCatalog } from '../../../lib/docsTypes';

const catalog = catalogJson as DocsCatalog;

export const metadata = {
  title: 'Documentation — WMPC',
};

export function generateStaticParams() {
  return allEntries(catalog).map((entry) => ({ slug: entry.slug }));
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = allEntries(catalog).find((e) => e.slug === slug);
  if (!entry) notFound();

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <div className="text-xs text-gray-500 flex items-center gap-2 flex-wrap">
        <Link href="/docs" className="text-blue-600 hover:underline">
          ← Documentation Portal
        </Link>
        <span>·</span>
        <span className="font-mono">{entry.source}</span>
        <span>·</span>
        <span>{Math.round(entry.size / 1024)} KB</span>
      </div>
      {/* The HTML is generated server-side from the repository's own markdown
          (marked, build-time) — first-party content, never user input. */}
      <article
        className="prose prose-sm max-w-none"
        dangerouslySetInnerHTML={{ __html: entry.html }}
      />
    </div>
  );
}
