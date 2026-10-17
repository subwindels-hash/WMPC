'use client';
import { useCallback, useEffect, useState } from 'react';

export default function KnowledgeGraphViewer() {
  const [nodes, setNodes] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [nodeType, setNodeType] = useState('product');
  const [entityLabel, setEntityLabel] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const loadNodes = useCallback(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${apiUrl}/api/v1/knowledge-graph/nodes`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setNodes(d.data ?? [])).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    loadNodes();
  }, [loadNodes]);

  const doSearch = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${apiUrl}/api/v1/knowledge-graph/search?q=${encodeURIComponent(search)}`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    setResults(data.data ?? []);
  };

  const addNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityLabel.trim()) return;
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/knowledge-graph/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ nodeType, entityType: nodeType, entityId: Date.now(), properties: { label: entityLabel.trim() } }),
    }).catch(() => {});
    setEntityLabel('');
    loadNodes();
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Knowledge Graph — nodes/edges/embeddings/search/insights + semantic search + AI intelligence</h3>
        <div className="flex gap-2 mt-3">
          <input className="border rounded p-2 flex-1 text-sm" placeholder="Semantic search NL e.g. buy shoes, fraud pattern, relationship" value={search} onChange={e => setSearch(e.target.value)} />
          <button type="button" onClick={doSearch} className="bg-black text-white px-3 rounded text-sm">Search</button>
        </div>
        <form onSubmit={addNode} className="mt-3 grid sm:grid-cols-3 gap-2">
          <select value={nodeType} onChange={e => setNodeType(e.target.value)} className="border rounded px-2.5 py-1.5 text-xs">
            <option value="product">product</option>
            <option value="vendor">vendor</option>
            <option value="customer">customer</option>
            <option value="category">category</option>
            <option value="security_event">security_event</option>
          </select>
          <input value={entityLabel} onChange={e => setEntityLabel(e.target.value)} placeholder="Entity label / semantic tag" className="border rounded px-2.5 py-1.5 text-xs" />
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">Add Graph Node</button>
        </form>
        <div className="mt-3 grid md:grid-cols-2 gap-4">
          <div>
            <h4 className="text-sm font-medium">Nodes — {nodes.length} (product/vendor/customer/order/category/brand/location/warehouse/campaign/payment/security_event/ai_model/document)</h4>
            <div className="mt-2 space-y-1 max-h-64 overflow-y-auto">
              {nodes.map((n: any) => <div key={n.id} className="text-xs p-2 bg-gray-50 rounded">{n.node_type} {n.entity_type ? `(${n.entity_type} ${n.entity_id})` : ''} • props {JSON.stringify(n.properties).slice(0,60)}</div>)}
              {nodes.length === 0 && <div className="text-xs text-gray-500">No nodes — node_type product/vendor/customer/order/category/brand/location/warehouse/campaign/payment/security_event/ai_model/document/entity_type/entity_id/properties/embeddings_id. Edges from/to/edge_type belongs_to/purchased/viewed/related/similar/supplied_by/properties/weight. Embeddings entity_type/entity_id/embedding vector/model_id. Search index query/results. Insights fraud_pattern/relationship_analysis/recommendation_reasoning/description/nodes/confidence. Semantic search NL/intent/context/relationship/similarity via semanticSearchScore, intentRecognition shopping/similarity/fraud/relationship/recommendation/general, fraudPatternDiscovery high-value velocity, relationshipAnalysis, recommendationReasoning.</div>}
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium">Semantic Search Results — {results.length}</h4>
            <div className="mt-2 space-y-1 max-h-64 overflow-y-auto">
              {results.map((r: any, i: number) => <div key={i} className="text-xs p-2 bg-blue-50 rounded flex justify-between"><span>{r.node?.node_type} {r.node?.entity_type} — score {r.score}</span><span className="text-gray-500">{JSON.stringify(r.node?.properties).slice(0,40)}</span></div>)}
              {results.length === 0 && <div className="text-xs text-gray-500">Search via semanticSearchScore query in properties 80 else words match, intentRecognition shopping/similarity/fraud/relationship/recommendation/general, fraudPatternDiscovery high-value velocity, relationshipAnalysis from/to/edge_type types, recommendationReasoning top category.</div>}
            </div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-green-50 dark:bg-green-900/10">
        <h4 className="font-semibold text-sm">AI Intelligence — knowledge retrieval, context-aware, recommendation reasoning, fraud pattern discovery, relationship analysis</h4>
        <div className="text-xs text-gray-600 mt-1">Models relationships between products/vendors/customers/orders/categories/brands/locations/warehouses/campaigns/payments/security events/AI models/documents. Semantic search NL search, intent recognition, context awareness, relationship/similarity search. AI intelligence knowledge retrieval, context-aware responses, recommendation reasoning, fraud pattern discovery, relationship analysis. Reuses Product/User/Order/ProductCategory/ProductBrand/Country/Warehouse/Campaign/PaymentTransaction/SecurityEvent/AiModel/ManagedDocument as nodes, embeddings via AiModel embedding.</div>
      </div>
    </div>
  );
}

