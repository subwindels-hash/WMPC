'use client';
import SearchIntelligenceManager from '@/components/searchIntelligence/SearchIntelligenceManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Search Intelligence Platform (AI Knowledge Base) — Step 171</h1>
      <p className="text-xs text-gray-500">Full-text/semantic/vector/hybrid search; autocomplete, spell correction, synonyms, suggestions, faceted search, saved/personalized/trending searches, search merchandising, AI ranking, multi-language; analytics on success rate, zero-result queries, conversion, CTR. NL enterprise search spans documents/policies/vendors/orders/contracts/conversations/tickets via existing owners (Steps 145/151/184/186/126/188). Pure hybridScore, rankResults, spellCheck, autocompleteSuggest, successRate, popularQueries.</p>
      <SearchIntelligenceManager />
    </div>
  );
}
