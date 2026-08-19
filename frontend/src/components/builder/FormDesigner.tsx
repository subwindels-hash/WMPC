'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// Visual form designer (spec §12). Lives inside the builder inspector when a
// `form` widget is selected: pick an existing form, or design its fields
// (type, label, required, options, conditional visibility) without code.
// Saving posts to the forms service, so the widget always renders the same
// definition the storefront submits against.

const FIELD_TYPES = [
  'text', 'email', 'phone', 'number', 'url', 'textarea', 'select', 'checkbox',
  'radio', 'date', 'time', 'file', 'hidden', 'acceptance',
] as const;

interface FormField {
  name: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  showWhen?: { field: string; equals: string };
}

interface FormSummary { id: number; name: string; slug: string; fields: FormField[]; isActive: boolean }

export default function FormDesigner({ formId, onSelect }: {
  formId?: number | string;
  onSelect: (form: FormSummary) => void;
}) {
  const [forms, setForms] = useState<FormSummary[]>([]);
  const [editing, setEditing] = useState<FormSummary | null>(null);
  const [name, setName] = useState('');
  const [fields, setFields] = useState<FormField[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get('/builder/forms').catch(() => null);
    if (res?.data?.data) setForms(res.data.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  function startNew() {
    setEditing({ id: 0, name: '', slug: '', fields: [], isActive: true });
    setName('');
    setFields([{ name: 'email', label: 'Email', type: 'email', required: true }]);
  }

  function startEdit(form: FormSummary) {
    setEditing(form);
    setName(form.name);
    setFields(form.fields ?? []);
  }

  function patchField(index: number, patch: Partial<FormField>) {
    setFields(fields.map((field, i) => i === index ? { ...field, ...patch } : field));
  }

  async function save() {
    if (!name.trim()) { toast.error('Give the form a name'); return; }
    setSaving(true);
    try {
      const res = await api.put('/builder/forms', {
        ...(editing?.id ? { id: editing.id } : {}),
        name: name.trim(),
        fields,
      });
      toast.success('Form saved');
      const saved = res.data?.data as FormSummary;
      onSelect(saved);
      setEditing(null);
      load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message || 'Could not save the form');
    } finally { setSaving(false); }
  }

  if (editing) {
    return (
      <div className="space-y-2 rounded-lg border border-gray-200 p-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-gray-700">{editing.id ? 'Edit form' : 'New form'}</p>
          <button type="button" className="text-[11px] text-gray-500" onClick={() => setEditing(null)}>Cancel</button>
        </div>
        <input
          className="w-full rounded border border-gray-300 px-2 py-1 text-xs"
          placeholder="Form name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        {fields.map((field, index) => (
          <div key={index} className="space-y-1 rounded border border-gray-200 p-2">
            <div className="flex gap-1">
              <input
                className="w-1/2 rounded border border-gray-300 px-1 py-0.5 text-[11px]"
                placeholder="Label"
                value={field.label}
                onChange={(event) => patchField(index, { label: event.target.value, name: field.name || event.target.value.toLowerCase().replace(/\W+/g, '_') })}
              />
              <select
                className="w-1/2 rounded border border-gray-300 px-1 py-0.5 text-[11px]"
                value={field.type}
                onChange={(event) => patchField(index, { type: event.target.value })}
              >
                {FIELD_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            <input
              className="w-full rounded border border-gray-300 px-1 py-0.5 text-[11px]"
              placeholder="Field name (a-z, _)"
              value={field.name}
              onChange={(event) => patchField(index, { name: event.target.value })}
            />
            {['select', 'radio'].includes(field.type) && (
              <input
                className="w-full rounded border border-gray-300 px-1 py-0.5 text-[11px]"
                placeholder="Options, comma separated"
                value={(field.options ?? []).join(', ')}
                onChange={(event) => patchField(index, { options: event.target.value.split(',').map((option) => option.trim()).filter(Boolean) })}
              />
            )}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1 text-[11px] text-gray-700">
                <input type="checkbox" checked={field.required} onChange={(event) => patchField(index, { required: event.target.checked })} />
                Required
              </label>
              <button type="button" className="text-[11px] text-red-600" onClick={() => setFields(fields.filter((_, i) => i !== index))}>
                Remove
              </button>
            </div>
          </div>
        ))}

        <button
          type="button"
          className="w-full rounded border border-dashed border-gray-300 py-1 text-[11px] text-gray-600 hover:border-primary-400"
          onClick={() => setFields([...fields, { name: `field_${fields.length + 1}`, label: `Field ${fields.length + 1}`, type: 'text', required: false }])}
        >
          + Add field
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="w-full rounded bg-primary-600 py-1 text-[11px] text-white disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save form'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-gray-200 p-2">
      <p className="text-xs font-semibold text-gray-700">Form</p>
      <select
        className="w-full rounded border border-gray-300 px-2 py-1 text-xs"
        value={String(formId ?? '')}
        onChange={(event) => {
          const form = forms.find((entry) => String(entry.id) === event.target.value);
          if (form) onSelect(form);
        }}
      >
        <option value="">Choose a form…</option>
        {forms.map((form) => <option key={form.id} value={form.id}>{form.name} ({form.fields?.length ?? 0} fields)</option>)}
      </select>
      <div className="flex gap-1">
        <button type="button" className="flex-1 rounded border border-gray-300 py-1 text-[11px] hover:bg-gray-50" onClick={startNew}>
          + New form
        </button>
        {formId && (
          <button
            type="button"
            className="flex-1 rounded border border-gray-300 py-1 text-[11px] hover:bg-gray-50"
            onClick={() => {
              const form = forms.find((entry) => String(entry.id) === String(formId));
              if (form) startEdit(form);
            }}
          >
            Edit fields
          </button>
        )}
      </div>
    </div>
  );
}
