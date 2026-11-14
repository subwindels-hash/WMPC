'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';

const ENDPOINTS = [
  { method: 'GET', path: '/barcode-studio/symbologies', auth: 'None', purpose: 'Symbology catalogue with validation rules' },
  { method: 'POST', path: '/barcode-studio/barcodes/validate', auth: 'Session', purpose: 'Validate data for a symbology without generating' },
  { method: 'POST', path: '/barcode-studio/barcodes/generate', auth: 'Session', purpose: 'Generate a barcode (PNG/SVG)' },
  { method: 'POST', path: '/barcode-studio/qr/generate', auth: 'Session', purpose: 'Generate a QR code from a structured payload' },
  { method: 'GET', path: '/barcode-studio/profile', auth: 'Session', purpose: 'Caller profile for the business-card generator' },
  { method: 'GET', path: '/barcode-studio/templates', auth: 'Session', purpose: 'Built-in + planned + your saved templates' },
  { method: 'POST', path: '/barcode-studio/templates', auth: 'Session', purpose: 'Save a template (SHARED requires Super Admin)' },
  { method: 'DELETE', path: '/barcode-studio/templates/:id', auth: 'Session', purpose: 'Delete your own template' },
  { method: 'POST', path: '/barcode-studio/labels/render', auth: 'Session', purpose: 'Render a label (PDF/PNG) from template or definition' },
  { method: 'POST', path: '/barcode-studio/business-cards/render', auth: 'Session', purpose: 'Render a QR business card + vCard payload' },
  { method: 'GET', path: '/barcode-studio/shipping/orders', auth: 'Session', purpose: 'Orders you may label (own orders; staff any)' },
  { method: 'POST', path: '/barcode-studio/shipping/label', auth: 'Session', purpose: 'Render a 4×6 label from a real order' },
  { method: 'POST', path: '/barcode-studio/bulk/preview', auth: 'Session', purpose: 'Parse + validate a CSV before running it' },
  { method: 'POST', path: '/barcode-studio/bulk/jobs', auth: 'Session', purpose: 'Create a bulk job (inline ≤500 rows, else queued)' },
  { method: 'GET', path: '/barcode-studio/bulk/jobs', auth: 'Session', purpose: 'Your recent bulk jobs' },
  { method: 'GET', path: '/barcode-studio/bulk/jobs/:id', auth: 'Session', purpose: 'Job status + per-row results' },
  { method: 'POST', path: '/barcode-studio/bulk/jobs/:id/process', auth: 'Session', purpose: 'Process/retry your queued or failed job now' },
  { method: 'GET', path: '/barcode-studio/history', auth: 'Session', purpose: 'Your generation history (metadata only)' },
  { method: 'GET', path: '/barcode-studio/admin/policy', auth: 'ADMIN+', purpose: 'Read the studio platform policy' },
  { method: 'PUT', path: '/barcode-studio/admin/policy', auth: 'SUPER_ADMIN', purpose: 'Update the studio platform policy (audited)' },
];

const CURL_EXAMPLE = `curl -X POST "$WMPC_API_BASE/barcode-studio/barcodes/generate" \\
  -H "Authorization: Bearer $WMPC_ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"symbology":"EAN_13","data":"400638133393","format":"PNG",
       "options":{"scale":3,"humanReadable":true}}'`;

function ApiIntegration() {
  return (
    <StudioShell
      title="API & Integration"
      subtitle="The studio is a normal authenticated WMPC API: session bearer token, role checks, per-IP rate limits, server-side validation and per-user history. There is no anonymous generation endpoint and no secret key in the browser."
    >
      <div className="space-y-5">
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold text-neutral-900">Endpoint reference</h2>
          <div className="mt-3 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Path (under /api/v1)</th>
                  <th className="py-2 pr-3">Auth</th>
                  <th className="py-2">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map((e) => (
                  <tr key={`${e.method} ${e.path}`} className="border-b border-neutral-100 align-top">
                    <td className="py-2 pr-3">
                      <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${e.method === 'GET' ? 'bg-sky-100 text-sky-800' : e.method === 'DELETE' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {e.method}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{e.path}</td>
                    <td className="py-2 pr-3 text-xs">{e.auth}</td>
                    <td className="py-2 text-xs text-neutral-600">{e.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="font-semibold text-neutral-900">Example request</h2>
            <pre className="mt-3 overflow-auto rounded-md bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-100">{CURL_EXAMPLE}</pre>
          </div>
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="font-semibold text-neutral-900">Guarantees</h2>
            <ul className="mt-3 list-inside list-disc space-y-1.5 text-sm text-neutral-700">
              <li>Every generation call is authenticated and written to your generation history (metadata only).</li>
              <li>Symbology validation runs server-side before encoding — invalid data returns typed errors, never a wrong image.</li>
              <li>60 generation requests per minute per IP (transport-level), plus payload-size and batch-row caps.</li>
              <li>Templates and bulk jobs are scoped to your account and tenant; shared templates require Super Admin.</li>
              <li>Generated files are returned to you and never stored server-side — there is no file store to leak.</li>
              <li>Policy toggles (studio on/off, bulk on/off, custom/shared templates) are Super Admin controlled and audited.</li>
            </ul>
          </div>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
          <p className="font-semibold text-neutral-800">OpenAPI</p>
          <p className="mt-1">
            These routes are part of the generated WMPC OpenAPI document (<code className="rounded bg-neutral-200 px-1">/api/v1/barcode-studio/*</code>),
            so the repository SDK and contract tests stay in sync with the live server.
          </p>
        </div>
      </div>
    </StudioShell>
  );
}

export default function ApiIntegrationPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <ApiIntegration />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
