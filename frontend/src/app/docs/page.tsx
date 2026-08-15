import Link from 'next/link';
import catalogJson from '../../lib/docs-catalog.json';
import type { DocsCatalog } from '../../lib/docsTypes';

const catalog = catalogJson as DocsCatalog;

export const metadata = {
  title: 'Documentation Portal — WMPC',
  description: 'WINDELS MarketPlace Community documentation: platform, commerce, APIs, SDKs, operations, security.',
};

export default function DocsPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Documentation Portal</h1>
      <p className="text-sm text-gray-500">
        STEP 212/233 artifact — {catalog.stats.files} documents · {catalog.stats.sections} sections ·{' '}
        {catalog.stats.artifacts} artifacts · source {catalog.sourceHash}. Every entry is rendered from the
        committed documentation; the same content is available as a self-contained single file at{' '}
        <code>docs/portal/index.html</code>.
      </p>

      {catalog.sections.map((section) => (
        <section key={section.id} className="space-y-2">
          <h2 className="text-lg font-semibold border-b pb-1">
            {section.title}{' '}
            <span className="text-xs text-gray-400 font-normal">({section.entries.length})</span>
          </h2>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {section.entries.map((entry) => (
              <li key={entry.slug}>
                <Link
                  href={`/docs/${entry.slug}`}
                  className="block border rounded-lg p-3 hover:border-blue-400 hover:bg-blue-50 transition"
                >
                  <span className="font-medium text-sm">{entry.title}</span>
                  <span className="block text-xs text-gray-400 font-mono">{entry.source}</span>
                  <span className="block text-xs text-gray-500 mt-1 line-clamp-2">{entry.excerpt}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold border-b pb-1">
          Generated artifacts <span className="text-xs text-gray-400 font-normal">({catalog.artifacts.length})</span>
        </h2>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {catalog.artifacts.map((artifact) => (
            <li key={artifact.path} className="border rounded-lg p-3">
              <span className="font-medium text-sm">{artifact.name}</span>
              <span className="block text-xs text-gray-400 font-mono">{artifact.path}</span>
              <span className="block text-xs text-gray-500 mt-1">{artifact.description}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
