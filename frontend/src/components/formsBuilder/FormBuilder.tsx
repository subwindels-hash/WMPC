'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 174 pure helpers (mirror of backend/src/services/formsBuilder.service.ts)
function validateSubmission(fields: Array<{ name: string; required?: boolean }>, data: Record<string, unknown>) {
  const missing = fields.filter(f => f.required && (data[f.name] === undefined || data[f.name] === null || data[f.name] === '')).map(f => f.name);
  return { ok: missing.length === 0, missing };
}
function validateFieldValue(field: { name: string; type: string; required?: boolean }, value: unknown) {
  if (field.required && (value === undefined || value === null || value === '')) return { ok: false, error: `${field.name} is required` };
  if (value === undefined || value === null || value === '') return { ok: true };
  if (field.type === 'number' && isNaN(Number(value))) return { ok: false, error: `${field.name} must be a number` };
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) return { ok: false, error: `${field.name} must be a valid email` };
  if (field.type === 'phone' && !/^\+?[0-9\s-]{7,15}$/.test(String(value))) return { ok: false, error: `${field.name} must be a valid phone` };
  return { ok: true };
}
function multiStepProgress(steps: number, current: number) {
  return { pct: Math.min(100, Math.round((current / Math.max(1, steps)) * 100)), next: current + 1, isLast: current >= Math.max(1, steps) };
}
function aiGenerateForm(prompt: string) {
  const p = prompt.toLowerCase();
  const fields: Array<{ name: string; type: string; label: string; required: boolean }> = [{ name: 'full_name', type: 'text', label: 'Full Name', required: true }];
  if (p.includes('email')) fields.push({ name: 'email', type: 'email', label: 'Email', required: true });
  if (p.includes('phone')) fields.push({ name: 'phone', type: 'phone', label: 'Phone', required: false });
  if (p.includes('feedback') || p.includes('comment') || p.includes('reason')) fields.push({ name: 'comments', type: 'textarea', label: 'Comments', required: false });
  if (p.includes('date') || p.includes('schedule')) fields.push({ name: 'preferred_date', type: 'date', label: 'Preferred Date', required: false });
  if (p.includes('rating') || p.includes('score')) fields.push({ name: 'rating', type: 'number', label: 'Rating (1-5)', required: true });
  return fields;
}

export default function FormBuilder() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [name, setName] = useState('Vendor Onboarding Application');
  const [slug, setSlug] = useState('vendor-onboarding');
  const [category, setCategory] = useState('vendor');
  const [prompt, setPrompt] = useState('Collect vendor email, phone, feedback and rating');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState('');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/forms-builder/templates`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setTemplates(d.data ?? [])).catch(() => {});
  }, []);

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const fields = aiGenerateForm(prompt);
    const res = await fetch(`${API}/api/v1/forms-builder/templates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, slug, category, fields }),
    });
    if (res.ok) { const d = await res.json(); setTemplates([d.data, ...templates]); setMsg(`Template "${name}" created with ${fields.length} AI-generated fields`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const genFields = aiGenerateForm(prompt);
  const fieldsForValidation = genFields.map(f => ({ name: f.name, type: f.type, required: f.required }));
  const validation = validateSubmission(fieldsForValidation, { full_name: 'Ada', email, rating });
  const fieldErrors = fieldsForValidation.map(f => validateFieldValue(f, f.name === 'email' ? email : f.name === 'rating' ? rating : 'Ada')).filter(r => !r.ok);
  const steps = multiStepProgress(3, 2);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Form Templates (AI generation) — {templates.length}</h3>
          <form onSubmit={createTemplate} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={slug} onChange={e => setSlug(e.target.value)} required />
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{['general','vendor','dispute','support','survey','onboarding','compliance'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={prompt} onChange={e => setPrompt(e.target.value)} title="AI prompt" />
            <button className="bg-black text-white px-3 rounded">Create (AI)</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {templates.map((t: any) => (
              <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{t.name} ({t.category})</span><span className="text-gray-500">v{t.version} • {(t.fields ?? []).length} fields</span></div>
            ))}
            {templates.length === 0 && <div className="text-gray-500">FormTemplate name/slug unique/category/fields JSON/version. aiGenerateForm(prompt) → email/phone/comments/date/rating fields. DynamicForm + FormSubmission already live at /intelligence/forms; e-signatures reuse Step 184 CLM; approval chains wire to Workflow Step 139.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Generated Fields Preview + Validation</h3>
          <div className="text-xs mt-2 space-y-1">
            {genFields.map((f, i) => <div key={i} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">{f.label} — <span className="text-gray-500">{f.type}{f.required ? ' *required' : ''}</span></div>)}
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <input className="border rounded p-2 w-full" placeholder="Email (validation demo)" value={email} onChange={e => setEmail(e.target.value)} />
            <input className="border rounded p-2 w-full" placeholder="Rating (number validation)" value={rating} onChange={e => setRating(e.target.value)} />
            <div>{validation.ok && fieldErrors.length === 0 ? <span className="text-green-600">✓ All validations pass (validateSubmission + validateFieldValue)</span> : <span className="text-red-600">✗ {[...validation.missing.map(m => `${m} missing`), ...fieldErrors.map(f => f.error)].join('; ')}</span>}</div>
            <div className="text-gray-500">Multi-step form: step 2 of 3 → <b>{steps.pct}%</b> complete, next step {steps.next} (multiStepProgress). Conditional logic evaluateConditional equals/contains/empty/not_empty; AI form generation via Copilot Step 137.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
