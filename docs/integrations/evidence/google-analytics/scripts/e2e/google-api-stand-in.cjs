// A LOCAL STAND-IN FOR GOOGLE'S APIS. It is not Google and proves nothing about Google.
//
// Google's servers cannot be reached from the machine these checks run on. The backend, outside
// production and only for a loopback address, can be pointed at this server instead
// (WMPC_GOOGLE_API_STANDIN_URL=http://127.0.0.1:5099). It answers the five requests the reporting
// service makes, in the shape of Google's published v1beta / v1alpha documentation as the service
// expects it, and records what it was asked — so that the checks can see WHAT WMPC ASKS OF GOOGLE:
// a signed assertion with the read-only scope, and nothing that identifies a person.
//
//   GET  /__requests          what has been asked so far (JSON)
//   POST /__reset             forget it
//   POST /__mode              { pageChangesEnabled: boolean, activeUsers: number }
const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.WMPC_GOOGLE_STANDIN_PORT || 5099);
let requests = [];
let mode = { pageChangesEnabled: false, activeUsers: 0 };
const state = { measurementId: process.env.WMPC_GA_MEASUREMENT_ID || 'G-VERIFY00001', streamId: '9000000001' };

const json = (res, status, body) => { const text = JSON.stringify(body); res.writeHead(status, { 'content-type': 'application/json' }); res.end(text); };
const decodePart = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

function reportRows(body) {
  const dimensions = (body.dimensions || []).map((d) => d.name);
  const metrics = (body.metrics || []).map((m) => m.name);
  const samples = { date: ['20261109', '20261110', '20261111'], pagePath: ['/', '/products', '/dashboard/invoices/[id]'], eventName: ['page_view', 'view_item', 'purchase'], country: ['Nigeria', 'Ghana', 'Kenya'], deviceCategory: ['mobile', 'desktop', 'tablet'], sessionDefaultChannelGroup: ['Direct', 'Organic Search', 'Referral'], streamId: [state.streamId] };
  const count = dimensions.length ? Math.min(3, ...dimensions.map((name) => (samples[name] || ['(stand-in)']).length)) : 1;
  return {
    dimensionHeaders: dimensions.map((name) => ({ name })),
    metricHeaders: metrics.map((name) => ({ name, type: 'TYPE_INTEGER' })),
    rows: Array.from({ length: count }, (_, row) => ({
      dimensionValues: dimensions.map((name) => ({ value: (samples[name] || ['(stand-in)'])[row] || '(stand-in)' })),
      metricValues: metrics.map((_, column) => ({ value: String((row + 1) * 10 + column) })),
    })),
    rowCount: count,
  };
}

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8');
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname === '/__requests') return json(res, 200, requests);
    if (url.pathname === '/__reset') { requests = []; return json(res, 200, { ok: true }); }
    if (url.pathname === '/__mode') { mode = { ...mode, ...JSON.parse(text || '{}') }; if (mode.measurementId) state.measurementId = mode.measurementId; return json(res, 200, mode); }

    const entry = { at: new Date().toISOString(), method: req.method, path: url.pathname + url.search, authorization: req.headers.authorization ? 'Bearer …' : null, contentType: req.headers['content-type'] || null };
    if (url.pathname === '/oauth2/token') {
      const form = new URLSearchParams(text);
      const assertion = form.get('assertion') || '';
      const parts = assertion.split('.');
      entry.grantType = form.get('grant_type');
      try {
        entry.assertionHeader = decodePart(parts[0]);
        const claims = decodePart(parts[1]);
        entry.assertionClaims = { iss: claims.iss, scope: claims.scope, aud: claims.aud, lifetimeSeconds: claims.exp - claims.iat, otherKeys: Object.keys(claims).filter((key) => !['iss', 'scope', 'aud', 'exp', 'iat'].includes(key)) };
        entry.signedBytes = `${parts[0]}.${parts[1]}`;
        entry.signature = parts[2];
      } catch { entry.assertionUnreadable = true; }
      requests.push(entry);
      return json(res, 200, { access_token: `stand-in-${crypto.randomBytes(6).toString('hex')}`, expires_in: 3600, token_type: 'Bearer' });
    }
    try { entry.body = text ? JSON.parse(text) : null; } catch { entry.body = text; }
    requests.push(entry);
    if (!req.headers.authorization) return json(res, 401, { error: { code: 401, status: 'UNAUTHENTICATED', message: 'stand-in: no token' } });
    if (/^\/analyticsadmin\/v1beta\/properties\/\d+\/dataStreams$/.test(url.pathname)) {
      const property = url.pathname.split('/')[4];
      return json(res, 200, { dataStreams: [{ name: `properties/${property}/dataStreams/${state.streamId}`, type: 'WEB_DATA_STREAM', displayName: 'stand-in web stream', webStreamData: { measurementId: state.measurementId, defaultUri: 'http://localhost:3000' } }] });
    }
    if (/^\/analyticsadmin\/v1alpha\/properties\/\d+\/dataStreams\/\d+\/enhancedMeasurementSettings$/.test(url.pathname)) {
      return json(res, 200, { name: `${url.pathname.slice('/analyticsadmin/v1alpha/'.length)}`, streamEnabled: true, pageChangesEnabled: mode.pageChangesEnabled, scrollsEnabled: false, outboundClicksEnabled: false, siteSearchEnabled: false, videoEngagementEnabled: false, fileDownloadsEnabled: false, formInteractionsEnabled: false });
    }
    if (/^\/analyticsdata\/v1beta\/properties\/\d+:runRealtimeReport$/.test(url.pathname)) {
      const byStream = ((entry.body && entry.body.dimensions) || []).some((d) => d.name === 'streamId');
      const rows = mode.activeUsers > 0 ? [{ ...(byStream ? { dimensionValues: [{ value: state.streamId }] } : {}), metricValues: [{ value: String(mode.activeUsers) }] }] : [];
      return json(res, 200, { ...(byStream ? { dimensionHeaders: [{ name: 'streamId' }] } : {}), metricHeaders: [{ name: 'activeUsers', type: 'TYPE_INTEGER' }], rows, rowCount: rows.length });
    }
    if (/^\/analyticsdata\/v1beta\/properties\/\d+:runReport$/.test(url.pathname)) return json(res, 200, reportRows(entry.body || {}));
    return json(res, 404, { error: { code: 404, status: 'NOT_FOUND', message: 'stand-in: unknown request' } });
  });
});
server.listen(PORT, '127.0.0.1', () => console.log(`stand-in for Google's APIs on http://127.0.0.1:${PORT} — not Google`));
