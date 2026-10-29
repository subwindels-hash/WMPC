'use client';

import { useState, type FormEvent } from 'react';

export interface StorefrontFormField {
  name: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  validation?: { minLength?: number; maxLength?: number; pattern?: string };
}

export function StorefrontNewsletterForm({
  heading,
  body,
  placeholder,
  buttonLabel,
  vendorId,
}: {
  heading: string;
  body: string;
  placeholder: string;
  buttonLabel: string;
  vendorId?: number | null;
}) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || status === 'submitting') return;
    setStatus('submitting');
    setMessage('');
    try {
      const response = await fetch('/api/v1/builder/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), ...(vendorId ? { vendorId } : {}) }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || json?.success === false) {
        setStatus('error');
        setMessage(json?.error?.message || json?.message || 'Unable to subscribe right now.');
        return;
      }
      setStatus('success');
      setEmail('');
      setMessage('Subscribed — thank you for joining our updates list.');
    } catch {
      setStatus('error');
      setMessage('Network error while subscribing. Please try again.');
    }
  }

  return (
    <form
      action="/api/v1/builder/newsletter/subscribe"
      method="post"
      onSubmit={handleSubmit}
      className="rounded-xl border border-gray-200 bg-gray-50 p-6"
    >
      <h3 className="text-lg font-semibold text-gray-900">{heading}</h3>
      {body && <p className="mt-1 text-sm text-gray-600">{body}</p>}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
        />
        <button
          className="wb-btn shrink-0 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-60"
          type="submit"
          disabled={status === 'submitting'}
        >
          {status === 'submitting' ? 'Subscribing…' : buttonLabel}
        </button>
      </div>
      {message && (
        <p
          role={status === 'error' ? 'alert' : 'status'}
          className={`mt-2 text-xs font-medium ${status === 'error' ? 'text-red-600' : 'text-emerald-700'}`}
        >
          {message}
        </p>
      )}
    </form>
  );
}

export function StorefrontDynamicForm({
  formId,
  fields,
  submitLabel,
  successMessage,
  redirectUrl,
}: {
  formId: number | string;
  fields: StorefrontFormField[];
  submitLabel: string;
  successMessage?: string;
  redirectUrl?: string;
}) {
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formId || status === 'submitting') return;
    const formEl = event.currentTarget;
    const formData = new FormData(formEl);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      if (field.type === 'checkbox' || field.type === 'acceptance') {
        payload[field.name] = formData.has(field.name);
      } else {
        const val = formData.get(field.name);
        if (val !== null) payload[field.name] = String(val);
      }
    }
    setStatus('submitting');
    setFeedback('');
    try {
      const response = await fetch(`/api/v1/builder/forms/${encodeURIComponent(String(formId))}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: payload }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || json?.success === false) {
        setStatus('error');
        setFeedback(json?.error?.message || json?.message || 'Submission failed. Please check your entries.');
        return;
      }
      setStatus('success');
      setFeedback(successMessage || 'Thank you — your submission has been received.');
      formEl.reset();
      if (redirectUrl && (redirectUrl.startsWith('/') || redirectUrl.startsWith('https://'))) {
        window.location.assign(redirectUrl);
      }
    } catch {
      setStatus('error');
      setFeedback('Network error while sending form. Please try again.');
    }
  }

  return (
    <form
      action={`/api/v1/builder/forms/${formId}/submit`}
      method="post"
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-gray-200 bg-white p-5"
    >
      {fields.length === 0 && (
        <p className="text-sm text-gray-500">Select or configure a form in the Form Designer to display fields here.</p>
      )}
      {fields.map((field) => (
        <label key={field.name} className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">
            {field.label}{field.required ? ' *' : ''}
          </span>
          {field.type === 'textarea' ? (
            <textarea
              name={field.name}
              required={field.required}
              placeholder={field.placeholder}
              className="h-24 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          ) : field.type === 'select' ? (
            <select
              name={field.name}
              required={field.required}
              defaultValue=""
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Choose…</option>
              {(field.options ?? []).map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          ) : field.type === 'radio' ? (
            <span className="flex flex-wrap gap-3">
              {(field.options ?? []).map((option) => (
                <span key={option} className="inline-flex items-center gap-1">
                  <input type="radio" name={field.name} value={option} required={field.required} /> {option}
                </span>
              ))}
            </span>
          ) : field.type === 'checkbox' || field.type === 'acceptance' ? (
            <input type="checkbox" name={field.name} required={field.required} />
          ) : field.type === 'hidden' ? (
            <input type="hidden" name={field.name} value={field.placeholder ?? ''} />
          ) : (
            <input
              type={field.type === 'phone' ? 'tel' : field.type}
              name={field.name}
              required={field.required}
              placeholder={field.placeholder}
              minLength={field.validation?.minLength}
              maxLength={field.validation?.maxLength}
              pattern={field.validation?.pattern}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          )}
          {field.helpText && <span className="mt-1 block text-xs text-gray-500">{field.helpText}</span>}
        </label>
      ))}
      {fields.length > 0 && (
        <button
          type="submit"
          disabled={status === 'submitting'}
          className="wb-btn rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-60"
        >
          {status === 'submitting' ? 'Sending…' : submitLabel}
        </button>
      )}
      {feedback && (
        <p
          role={status === 'error' ? 'alert' : 'status'}
          className={`text-xs font-medium ${status === 'error' ? 'text-red-600' : 'text-emerald-700'}`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
