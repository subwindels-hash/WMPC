'use client';
import { useEffect, useState } from 'react';

export default function AiModelManager() {
  const [models, setModels] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/ai-models`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setModels(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4"><h3 className="font-semibold">AI Models — {models.length} + versions + training + deployments + drift + guardrails + human reviews + cost + audit + explainability + prompts</h3><div className="mt-2 space-y-2">{models.map((m: any) => <div key={m.id} className="text-xs p-2 bg-gray-50 rounded">{m.name} — {m.model_type} {m.provider} v{m.version} {m.status} • eval accuracy {m.eval_metrics?.accuracy ?? 'n/a'} latency {m.eval_metrics?.latency_ms ?? 'n/a'}ms</div>)}{models.length === 0 && <div className="text-xs text-gray-500">AiModel name/model_type llm/vision/embedding/stt/tts/provider openai/anthropic/local/custom/version/status DRAFT/EVALUATING/DEPLOYED/RETIRED/config/eval_metrics/guardrails + AiModelVersion version/config/training_metadata/eval_metrics/changelog + TrainingMetadata dataset_name/size/epochs/accuracy/loss/hyperparameters + ModelDeployment environment dev/staging/prod/version/status DEPLOYING/DEPLOYED/FAILED/ROLLED_BACK + ModelDrift drift_type data/concept/score/threshold + ModelGuardrailLog type max_output/content_filter/pii_filter/input/output/blocked + HumanReview input/output/reviewer/decision APPROVED/REJECTED/NEEDS_EDIT + ModelCostTracking tokens_used/cost/date + AiAuditLog action prompt_version/model_deploy/eval/guardrail_block/human_review + ExplainabilityReport input/output/explanation feature_importance/reasoning + PromptVersion version/template/variables/changelog. Pure evaluateModelAccuracy, detectDrift, calculateModelCost, guardrailCheck, prompt versioning, deployment rollback, explainability.</div>}</div></div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10"><h4 className="font-semibold text-sm">MLOps — registry + versioning + training + eval + deployment + rollback + drift + guardrails + human review + cost + audit + explainability</h4><div className="text-xs text-gray-600 mt-1">Model/prompt registry & versioning, training metadata dataset/epochs/accuracy/loss/hyperparameters, eval metrics accuracy/latency/cost, deployment pipelines dev/staging/prod, rollback version, drift detection data/concept score, guardrails max_output/content_filter/pii_filter, human review APPROVED/REJECTED/NEEDS_EDIT/feedback, cost tracking tokens_used/cost/date, AI audit logs action/actor/metadata, explainability feature_importance/reasoning. Reuses AiModel/AiPrompt/AiAgent/AiAgentTask.</div></div>
    </div>
  );
}
