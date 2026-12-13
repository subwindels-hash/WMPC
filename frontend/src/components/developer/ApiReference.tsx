'use client';

import { useState } from 'react';
import Link from 'next/link';
import reference from '@/lib/public-api-reference.json';

interface Media { schema: Record<string, unknown>; example: unknown }
interface Operation {
  operationId: string; tags: string[]; summary: string; description: string;
  security: unknown[];
  parameters: { name: string; in: string; required: boolean; description: string; schema: Record<string, unknown> }[];
  requestBody?: { required: boolean; content: { 'application/json': Media } };
  responses: Record<string, { description: string; content: { 'application/json': Media } }>;
  'x-rate-limit': string; 'x-notes': string; 'x-example-query': string;
}
interface Reference {
  info: { version: string }; tags: { name: string }[];
  paths: Record<string, Record<string, Operation>>;
}
const document = reference as unknown as Reference;
export const API_OPERATIONS = Object.entries(document.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => ({ path, method: method.toUpperCase(), ...operation })),
);
type Endpoint = (typeof API_OPERATIONS)[number];

export function requestExample(op: Endpoint, language: 'curl' | 'JavaScript' | 'Python'): string {
  const url = `https://api.example.invalid${op.path.replace(/\{\w+\}/g, '101')}${op['x-example-query'] ? `?${op['x-example-query']}` : ''}`;
  const body = op.requestBody?.content['application/json'].example;
  const apiKeyAuth = op.security.some((s) => s && typeof s === 'object' && 'developerApiKey' in (s as object));
  const authHeader = apiKeyAuth ? 'Bearer wmck_<api-key>' : 'Bearer <access-token>';
  const idempotent = op.parameters.some((p) => p.name === 'Idempotency-Key');
  if (language === 'curl') {
    const parts = [`curl --request ${op.method} '${url}'`];
    if (op.security.length) parts.push(`  --header 'Authorization: ${authHeader}'`);
    if (idempotent) parts.push("  --header 'Idempotency-Key: <unique-key-per-operation>'");
    if (body !== undefined) parts.push("  --header 'Content-Type: application/json'", `  --data '${JSON.stringify(body).replace(/'/g, "'\\''")}'`);
    return '# Replace the example origin with your authorized deployment.\n' + parts.join(' \\\n');
  }
  if (language === 'Python') {
    const lines = [
      '# Replace the example origin with your authorized deployment.',
      'import requests',
      '',
      `response = requests.request(${JSON.stringify(op.method)}, ${JSON.stringify(url)},`,
      '    headers={',
      ...(op.security.length ? [`        "Authorization": "${authHeader}",`] : []),
      ...(idempotent ? ['        "Idempotency-Key": "<unique-key-per-operation>",'] : []),
      ...(body !== undefined ? ['        "Content-Type": "application/json",'] : []),
      '    },',
      ...(body !== undefined ? [`    json=${JSON.stringify(body).replace(/"([^"]+)":/g, '"$1":')},`] : []),
      '    timeout=15,',
      ')',
      'result = response.json()',
      'if not response.ok or not result.get("success"):',
      '    raise RuntimeError(result.get("error", {}).get("message", "Request failed"))',
      '# Use result["data"] in memory; do not log credentials or personal data.',
    ];
    return lines.join('\n');
  }
  const headers = { ...(op.security.length ? { Authorization: authHeader } : {}), ...(idempotent ? { 'Idempotency-Key': '<unique-key-per-operation>' } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) };
  return `// Replace the example origin with your authorized deployment.\nconst response = await fetch(${JSON.stringify(url)}, {\n  method: '${op.method}',\n  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')},${body !== undefined ? `\n  body: JSON.stringify(${JSON.stringify(body, null, 2).replace(/\n/g, '\n  ')}),` : ''}\n});\nconst result = await response.json();\nif (!response.ok || !result.success) {\n  throw new Error(result.error?.message ?? 'Request failed');\n}\n// Use result.data in memory; do not log credentials or personal data.`;
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(code); setStatus('Copied'); }
    catch { setStatus('Copy unavailable — select the text below.'); }
  }
  return <div className="my-3 min-w-0 overflow-hidden rounded-lg border border-slate-300">
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-3 py-2 text-xs">
      <span className="font-semibold">{label}</span>
      <button type="button" onClick={copy} className="rounded border border-slate-400 bg-white px-3 py-2 font-semibold hover:bg-slate-200" aria-label={`Copy ${label}`}>Copy</button>
      <span role="status">{status}</span>
    </div>
    <textarea readOnly wrap="off" spellCheck={false} aria-label={label} value={code} rows={Math.min(18, Math.max(3, code.split('\n').length + 1))} className="block w-full resize-y overflow-auto border-0 bg-[#18212f] p-4 font-mono text-xs leading-relaxed text-slate-100" />
  </div>;
}
const json = (value: unknown) => JSON.stringify(value, null, 2);

function EndpointDetails({ op, searching }: { op: Endpoint; searching: boolean }) {
  const [language, setLanguage] = useState<'curl' | 'JavaScript' | 'Python'>('curl');
  const apiKeyAuth = op.security.some((s) => s && typeof s === 'object' && 'developerApiKey' in (s as object));
  return <details id={op.operationId} open={searching || undefined} className="min-w-0 rounded-xl border border-slate-300 bg-white">
    <summary className="cursor-pointer rounded-xl p-4 focus-visible:outline-offset-4">
      <span className="mr-3 inline-block rounded bg-slate-900 px-2 py-1 text-xs font-bold text-white">{op.method}</span>
      <span className="break-all font-mono text-sm font-semibold">{op.path}</span>
      <span className="mt-2 block text-sm text-slate-600">{op.summary}</span>
    </summary>
    <div className="min-w-0 space-y-5 border-t border-slate-200 p-4 sm:p-6">
      <p className="text-sm leading-6">{op.description}</p>
      <p className="rounded-lg bg-slate-100 p-3 text-sm"><strong>Authentication & permissions: </strong>{apiKeyAuth ? 'Server-to-server API key (Authorization: Bearer wmck_… or X-API-Key). Scoped, sandbox/production-separated; secrets are shown only at creation or rotation.' : op.security.length ? 'Bearer JWT for an active account. Ownership, account role and tenant checks still apply; a token does not grant access to another account’s resources.' : 'No bearer token required. Tenant resolution and global request limits still apply.'}</p>
      <div><h3 className="font-bold">Parameters</h3>
        <ul className="mt-2 space-y-3 text-sm">{op.parameters.map((param) => <li key={`${param.in}-${param.name}`} className="min-w-0 rounded border border-slate-200 p-3">
          <p><code className="break-all font-bold">{param.name}</code> · {param.in} · {param.required ? 'required' : 'optional'}</p>
          <p className="mt-1 text-slate-600">{param.description}</p>
          <pre aria-label={`${param.name} schema`} className="mt-2 whitespace-pre-wrap break-all text-xs">{json(param.schema)}</pre>
        </li>)}</ul>
      </div>
      {op.requestBody && <section><h3 className="font-bold">JSON request body ({op.requestBody.required ? 'required' : 'optional'})</h3>
        <CodeBlock label={`${op.summary} request schema`} code={json(op.requestBody.content['application/json'].schema)} />
        <CodeBlock label={`${op.summary} request example`} code={json(op.requestBody.content['application/json'].example)} />
      </section>}
      <section><h3 className="font-bold">Request example</h3>
        <p className="mt-1 text-sm text-slate-600">Copy only: nothing runs here. The example.invalid host is intentionally non-operational. Replace it with your assigned deployment; use test accounts and resources when available.</p>
        <div className="mt-3 flex gap-2" role="group" aria-label={`Example language for ${op.summary}`}>
          {(['curl', 'JavaScript', 'Python'] as const).map((lang) => <button type="button" key={lang} aria-pressed={language === lang} onClick={() => setLanguage(lang)} className={`rounded border px-3 py-2 text-sm font-semibold ${language === lang ? 'bg-slate-900 text-white' : 'border-slate-400 bg-white text-slate-900'}`}>{lang}</button>)}
        </div>
        {/* Remount so global translation observers do not retain the previous example’s accessibility labels. */}
        <CodeBlock key={language} label={`${op.summary} ${language} example`} code={requestExample(op, language)} />
      </section>
      <section><h3 className="font-bold">{Object.keys(op.responses).find((status) => status.startsWith('2')) ?? '200'} · Success</h3>
        <p className="mt-1 text-sm text-slate-600">Response schemas show selected, source-reviewed fields only; additional fields may be returned. They are not exhaustive runtime response validators. All examples are synthetic.</p>
        <CodeBlock label={`${op.summary} response example`} code={json((op.responses[Object.keys(op.responses).find((status) => status.startsWith('2')) ?? '200']).content['application/json'].example)} />
        <details><summary className="cursor-pointer py-2 text-sm font-semibold">Success response schema</summary><CodeBlock label={`${op.summary} response schema`} code={json((op.responses[Object.keys(op.responses).find((status) => status.startsWith('2')) ?? '200']).content['application/json'].schema)} /></details>
      </section>
      <section><h3 className="font-bold">Errors</h3>
        <p className="mt-1 text-sm text-slate-600">Errors can also come from tenant resolution and global middleware. Message text may vary; handle HTTP status and error code rather than matching messages.</p>
        <dl className="mt-2 space-y-2 text-sm">{Object.entries(op.responses).filter(([status]) => !status.startsWith('2')).map(([status, response]) => <div key={status}><dt className="inline font-mono font-bold">{status}</dt><dd className="ml-2 inline">{response.description}</dd></div>)}</dl>
        <details><summary className="cursor-pointer py-2 text-sm font-semibold">Error schema and example</summary>
          <CodeBlock label={`${op.summary} error schema`} code={json((op.responses['400'] ?? op.responses['403'] ?? op.responses[Object.keys(op.responses).find((status) => !status.startsWith('2')) ?? '400']).content['application/json'].schema)} />
          <CodeBlock label={`${op.summary} error example`} code={json((op.responses['400'] ?? op.responses['403'] ?? op.responses[Object.keys(op.responses).find((status) => !status.startsWith('2')) ?? '400']).content['application/json'].example)} />
        </details>
      </section>
      <section className="space-y-2 text-sm"><h3 className="font-bold">Pagination, limits & behavior</h3><p>{op['x-notes']}</p><p>{op['x-rate-limit']}</p></section>
      <a href={`#${op.operationId}`} className="inline-block py-2 text-sm font-semibold underline">Link to this operation</a>
    </div>
  </details>;
}

export default function ApiReference() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All groups');
  const term = query.trim().toLowerCase();
  const filtered = API_OPERATIONS.filter((op) => (group === 'All groups' || op.tags.includes(group)) && `${op.method} ${op.path} ${op.summary} ${op.description} ${op.tags.join(' ')}`.toLowerCase().includes(term));
  return <div className="mx-auto min-w-0 max-w-6xl px-4 py-8 text-slate-900 sm:px-6">
    <nav aria-label="Developer breadcrumbs" className="flex flex-wrap gap-2 text-sm"><Link href="/developer" className="underline">Developer platform</Link><span aria-hidden="true">/</span><span>API Documentation</span></nav>
    <header className="my-6 rounded-2xl border border-slate-300 p-6 wmpc-metallic-silver sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest">WMPC · REST API v1 · Reference {document.info.version}</p>
      <h1 className="mt-3 text-3xl font-black sm:text-4xl">API Documentation</h1>
      <p className="mt-4 max-w-3xl text-sm leading-6">A reviewed integration reference for {API_OPERATIONS.length} implemented operations, separate from customer Help &amp; Guides and private platform engineering documentation. This is a limited public subset, not a promise that every platform capability is available as an integration API.</p>
      <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold"><a href="/developer/api/openapi.json" download="wmpc-public-api-v1.json" className="underline">Download OpenAPI 3.1</a><Link href="/support" className="underline">Integration support</Link><Link href="/developer/licensing/v1" className="underline">Licensing API v1</Link><a href="#authentication" className="underline">Authentication guide</a></div>
    </header>
    <div className="mb-8 grid gap-4 lg:grid-cols-2">
      <section id="authentication" className="min-w-0 rounded-xl border border-slate-300 p-5">
        <h2 className="text-lg font-bold">Authentication & credential lifecycle</h2>
        <div className="mt-3 space-y-3 text-sm leading-6">
          <p>Sign in with your existing account. If two-factor authentication is required, complete the verification step. Use the returned access token in <code>Authorization: Bearer &lt;access-token&gt;</code>. The server rechecks the current account and permissions. Use only your own or expressly authorized resources.</p>
          <p>Refresh rotates the refresh token. Store the new pair securely and serialize refresh attempts. On 401, refresh once if appropriate, then require sign-in; do not loop. Signing out revokes refresh sessions, not every already-issued access JWT.</p>
          <p>Never put credentials in URLs, source control, logs or copied support requests. Use TLS and an appropriate secure credential store. The developer key workspace creates/revokes key records, but those keys are <strong>not an authentication adapter for the v1 endpoints documented here</strong>. No OAuth grant flow is certified by this reference.</p>
          <p>Where needed, <code>X-Tenant-ID</code> accepts an assigned numeric ID or slug. Omitting it may restore the account’s tenant. It cannot be used to switch to another tenant without authorization.</p>
        </div>
      </section>
      <section className="min-w-0 rounded-xl border border-slate-300 p-5">
        <h2 className="text-lg font-bold">Envelopes, pagination & safe retries</h2>
        <div className="mt-3 space-y-3 text-sm leading-6">
          <p>Success: <code>{'{ success: true, data, meta? }'}</code>. Errors: <code>{'{ success: false, error: { code, message, details? } }'}</code>. Validation details contain field/message entries. Paginated operations return <code>meta.pagination</code> with page, limit, total and totalPages.</p>
          <p>The default global quota is 200 requests per 15 minutes per IP; sign-in and two-factor verification default to 20 per 15 minutes per email/IP. Deployments can change limits. Follow RateLimit-* and Retry-After headers. On 429, wait; on transient server errors, use bounded exponential backoff with jitter only when retrying is safe. Do not blindly retry authentication or mutation requests.</p>
          <p>No live console or shared sandbox is configured here. Opening this page never sends sample API requests. Even read endpoints may record analytics or initialize a missing wallet; copy examples only when you intend to call them.</p>
          <p>The marketplace uses <code>/api/v1</code>. A separate reseller-specific API is not a general marketplace v2 contract.</p>
        </div>
      </section>
    </div>
    <section className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6" aria-labelledby="scope-heading">
      <h2 id="scope-heading" className="font-bold">Scope & unsupported integration claims</h2>
      <p className="mt-2">This edition covers authentication, profile, catalogue, search, order reads, wallet reads, configured payment gateways, order delivery, digital library, appointments and tickets. Checkout/order creation, payment settlement, vendor writes and privileged operations are not certified by this subset. Their omission does not mean the underlying marketplace feature is absent.</p>
      <p className="mt-2">Webhook registration records exist in the developer area, but a general outbound event delivery contract — event payloads, delivery signatures, retries and deduplication — has not been established. No webhook integration guide, GraphQL API, downloadable SDK or OAuth flow is promised here. Ask <Link href="/support" className="font-semibold underline">support</Link> about your integration requirements.</p>
    </section>
    <section aria-labelledby="reference-heading">
      <h2 id="reference-heading" className="text-2xl font-black">Endpoint reference</h2>
      <div className="my-5 grid gap-4 rounded-xl border border-slate-300 bg-slate-50 p-4 sm:grid-cols-[1fr_auto]">
        <div><label htmlFor="api-search" className="block text-sm font-semibold">Search endpoints</label><input id="api-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Method, path, purpose or group" className="mt-2 w-full min-w-0 rounded-lg border border-slate-400 bg-white p-3 text-sm" /></div>
        <div><label htmlFor="api-group" className="block text-sm font-semibold">Functional group</label><select id="api-group" value={group} onChange={(event) => setGroup(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-400 bg-white p-3 text-sm"><option value="All groups">All groups</option>{document.tags.map((tag) => <option key={tag.name} value={tag.name}>{tag.name}</option>)}</select></div>
      </div>
      <p role="status" className="mb-4 text-sm text-slate-600">{filtered.length} of {API_OPERATIONS.length} operations</p>
      {filtered.length === 0 && <div className="rounded-xl border border-slate-300 p-6"><p>No endpoints matched.</p><button type="button" className="mt-3 rounded border border-slate-500 px-4 py-2 font-semibold" onClick={() => { setQuery(''); setGroup('All groups'); }}>Clear filters</button></div>}
      <div className="space-y-8">{document.tags.map((tag) => {
        const operations = filtered.filter((op) => op.tags.includes(tag.name));
        return operations.length > 0 && <section key={tag.name} aria-label={`${tag.name} endpoints`}><h2 className="mb-3 text-xl font-bold">{tag.name}</h2><div className="space-y-3">{operations.map((op) => <EndpointDetails key={op.operationId} op={op} searching={!!term} />)}</div></section>;
      })}</div>
    </section>
    <footer className="mt-10 flex flex-wrap gap-5 border-t border-slate-300 py-6 text-sm font-semibold"><Link href="/developer" className="underline">Developer workspace</Link><Link href="/support" className="underline">Contact support</Link><Link href="/help" className="underline">Customer Help Center</Link></footer>
  </div>;
}
