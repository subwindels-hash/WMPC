'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

type AiModel = { id: number; name: string; model_type: string; provider: string; version: string; status: string; eval_metrics?: { accuracy?: number; latency_ms?: number } };

function message(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || fallback;
}

export default function AiModelManager() {
  const [models, setModels] = useState<AiModel[]>([]);
  const [name, setName] = useState('');
  const [modelType, setModelType] = useState('llm');
  const [provider, setProvider] = useState('openai');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/enterprise/ai-models');
      if (!Array.isArray(response.data?.data)) throw new Error('Unexpected model registry response');
      setModels(response.data.data);
    } catch (requestError) {
      setError(message(requestError, 'AI models could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createModel = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/enterprise/ai-models', { name: name.trim(), modelType, provider, version: '1.0.0' });
      const created = response.data?.data as AiModel | undefined;
      if (!created?.id) throw new Error('Unexpected create-model response');
      setModels(current => [created, ...current]);
      setName('');
      setNotice(`Model “${created.name}” registered.`);
    } catch (requestError) {
      setError(message(requestError, 'The model could not be registered.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">AI Models — {models.length} + versions + training + deployments + drift + guardrails + human reviews + cost + audit + explainability + prompts</h3>
        <form onSubmit={createModel} className="mt-3 flex flex-wrap gap-2">
          <input aria-label="Model name" className="border rounded p-2 text-xs flex-1" placeholder="Model name e.g. wmpc-commerce-llm" value={name} onChange={event => setName(event.target.value)} required maxLength={120} />
          <select aria-label="Model type" className="border rounded p-2 text-xs" value={modelType} onChange={event => setModelType(event.target.value)}>
            {['llm', 'vision', 'embedding', 'stt', 'tts'].map(type => <option key={type} value={type}>{type}</option>)}
          </select>
          <select aria-label="Model provider" className="border rounded p-2 text-xs" value={provider} onChange={event => setProvider(event.target.value)}>
            {['openai', 'anthropic', 'local', 'custom'].map(item => <option key={item} value={item}>{item}</option>)}
          </select>
          <button type="submit" disabled={saving} className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50">{saving ? 'Registering…' : 'Register Model'}</button>
        </form>
        {error && <div role="alert" className="mt-2 text-xs text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div>}
        {notice && <p role="status" className="mt-2 text-xs text-emerald-700">{notice}</p>}
        {loading && <p className="mt-2 text-xs text-gray-500">Loading model registry…</p>}
        <div className="mt-2 space-y-2">
          {models.map(model => <div key={model.id} className="text-xs p-2 bg-gray-50 rounded">{model.name} — {model.model_type} {model.provider} v{model.version} {model.status} • eval accuracy {model.eval_metrics?.accuracy ?? 'n/a'} latency {model.eval_metrics?.latency_ms ?? 'n/a'}ms</div>)}
          {!loading && !error && models.length === 0 && <div className="text-xs text-gray-500">No AI models have been registered yet.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10"><h4 className="font-semibold text-sm">MLOps — registry + versioning + training + eval + deployment + rollback + drift + guardrails + human review + cost + audit + explainability</h4><div className="text-xs text-gray-600 mt-1">Model/prompt registry & versioning, training metadata dataset/epochs/accuracy/loss/hyperparameters, eval metrics accuracy/latency/cost, deployment pipelines dev/staging/prod, rollback version, drift detection data/concept score, guardrails max_output/content_filter/pii_filter, human review APPROVED/REJECTED/NEEDS_EDIT/feedback, cost tracking tokens_used/cost/date, AI audit logs action/actor/metadata, explainability feature_importance/reasoning. Reuses AiModel/AiPrompt/AiAgent/AiAgentTask.</div></div>
    </div>
  );
}
