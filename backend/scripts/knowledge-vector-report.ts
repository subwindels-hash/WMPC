/**
 * Operator report for the vector layer (§11–§14).
 *
 * Answers four questions with measurements instead of assumptions:
 *   • which embedding backend is active, and is it semantic?
 *   • does this database have pgvector, and is an ANN index actually in play?
 *   • how expensive is one semantic query at the current index size?
 *   • which backend produced the stored vectors (a mismatch disables retrieval)?
 *
 * Usage: node --env-file=.env --import tsx scripts/knowledge-vector-report.ts
 */
import { prisma } from '../src/config/database.js';
import {
  embeddingBackendInfo,
  embeddingProviderHealth,
  semanticKnowledgeSearch,
  vectorCapability,
} from '../src/services/knowledgeEmbedding.service.js';

void (async () => {
  const backend = embeddingBackendInfo();
  const capability = await vectorCapability({ force: true });
  const stored = await prisma.searchIndex.groupBy({ by: ['vector_provider'], _count: { _all: true } });
  const sizes = await prisma.$queryRawUnsafe<Array<{ rows: bigint | number; bytes: bigint | number }>>(
    'select count(*) as rows, coalesce(sum(pg_column_size(vector)),0) as bytes from search_indexes where vector is not null',
  );

  console.log('embedding backend :', backend.provider, `(${backend.model}${backend.dimension ? `, ${backend.dimension}d` : ''})`, '| semantic:', backend.semantic);
  console.log('stored vectors    :', stored.map((row) => `${row.vector_provider ?? 'none'}:${row._count._all}`).join(' ') || 'none');
  console.log('vector payload    :', Number(sizes[0]?.rows ?? 0), 'rows,', Number(sizes[0]?.bytes ?? 0), 'bytes');
  console.log('index engine      :', capability.engine, '|', capability.note);
  console.log('pgvector          : available:', capability.extensionAvailable, '| installed:', capability.extensionInstalled, '| version:', capability.version ?? '—');
  const health = embeddingProviderHealth();
  console.log('provider health   :', `calls=${health.calls} failures=${health.failures}`, health.lastError ? `last="${health.lastError}"` : '');

  const mismatched = stored
    .filter((row) => row.vector_provider && row.vector_provider !== backend.provider)
    .reduce((total, row) => total + row._count._all, 0);
  if (mismatched > 0) {
    console.log(`WARNING           : ${mismatched} row(s) were embedded by another backend and cannot be compared; run a rebuild to re-embed.`);
  }

  const timings: number[] = [];
  for (let index = 0; index < 5; index += 1) {
    const started = Date.now();
    await semanticKnowledgeSearch('returns and refunds', { limit: 5 });
    timings.push(Date.now() - started);
  }
  timings.sort((a, b) => a - b);
  console.log('query cost        :', `min=${timings[0]}ms median=${timings[2]}ms max=${timings[timings.length - 1]}ms (5 runs)`);

  await prisma.$disconnect();
})();
