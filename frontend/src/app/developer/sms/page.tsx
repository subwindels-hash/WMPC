import Link from 'next/link';

const js = `// Set WMPC_BASE_URL, WMPC_API_KEY, SMS_SENDER_ID, SMS_TEST_RECIPIENT,
// and a persistent WMPC_IDEMPOTENCY_KEY for this campaign.
// Use an approved production credential and recipient; no delivery is guaranteed.
const base = process.env.WMPC_BASE_URL + '/api/v1/sms-api';
const headers = { Authorization: 'Bearer ' + process.env.WMPC_API_KEY, 'Content-Type': 'application/json' };
const payload = { senderId: Number(process.env.SMS_SENDER_ID), body: 'Your account update',
  recipients: [process.env.SMS_TEST_RECIPIENT], messageType: 'TRANSACTIONAL' };
const quote = await fetch(base + '/quote', { method: 'POST', headers, body: JSON.stringify(payload) }).then(r => r.json());
if (!quote.success) throw new Error(quote.error?.message);
const response = await fetch(base + '/messages', { method: 'POST',
  headers: { ...headers, 'Idempotency-Key': process.env.WMPC_IDEMPOTENCY_KEY },
  body: JSON.stringify({ ...payload, expectedTotalKobo: quote.data.estimatedTotalKobo }) });
console.log(await response.json()); // queued is not delivered`;
const python = `import os, json, urllib.request
base = os.environ['WMPC_BASE_URL'] + '/api/v1/sms-api'
headers = {'Authorization': 'Bearer ' + os.environ['WMPC_API_KEY'], 'Content-Type': 'application/json'}
payload = {'senderId': int(os.environ['SMS_SENDER_ID']), 'body': 'Your account update',
           'recipients': [os.environ['SMS_TEST_RECIPIENT']], 'messageType': 'TRANSACTIONAL'}
def post(path, data, extra=None):
    req = urllib.request.Request(base + path, json.dumps(data).encode(), headers | (extra or {}), method='POST')
    with urllib.request.urlopen(req) as response: return json.load(response)
quote = post('/quote', payload)
result = post('/messages', payload | {'expectedTotalKobo': quote['data']['estimatedTotalKobo']},
              {'Idempotency-Key': os.environ['WMPC_IDEMPOTENCY_KEY']})
print(result)  # queued is not delivered`;
const php = `<?php
$base = getenv('WMPC_BASE_URL') . '/api/v1/sms-api';
$key = getenv('WMPC_API_KEY');
$payload = ['senderId' => (int)getenv('SMS_SENDER_ID'), 'body' => 'Your account update',
  'recipients' => [getenv('SMS_TEST_RECIPIENT')], 'messageType' => 'TRANSACTIONAL'];
function post_sms($url, $key, $data, $extra = []) {
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => array_merge(['Authorization: Bearer ' . $key, 'Content-Type: application/json'], $extra),
    CURLOPT_POSTFIELDS => json_encode($data)]);
  $raw = curl_exec($c); $status = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
  if ($raw === false || $status >= 400) throw new RuntimeException('WMPC request failed');
  return json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
}
$quote = post_sms($base . '/quote', $key, $payload);
$payload['expectedTotalKobo'] = $quote['data']['estimatedTotalKobo'];
$result = post_sms($base . '/messages', $key, $payload, ['Idempotency-Key: ' . getenv('WMPC_IDEMPOTENCY_KEY')]);
print_r($result); // queued is not delivered`;
const recovery = `// After an uncertain submission, check the SAME key before making a new campaign.
const response = await fetch(base + '/campaigns/lookup', { headers: {
  Authorization: 'Bearer ' + process.env.WMPC_API_KEY,
  'Idempotency-Key': process.env.WMPC_IDEMPOTENCY_KEY,
} });
const result = await response.json();
if (!result.success) throw new Error(result.error?.message);
if (result.data.found) console.log('Existing campaign:', result.data.id);
else console.log('Not found yet: the original request might still arrive. Keep the same key.');`;
const code = 'mt-3 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100';

export default function SmsDeveloperGuide() {
  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-12 text-slate-900 sm:px-6">
    <div><Link href="/developer" className="text-sm font-bold text-indigo-700">← Developer portal</Link><p className="mt-6 text-xs font-bold uppercase tracking-widest text-indigo-700">WMPC developer API · v1</p><h1 className="mt-2 text-3xl font-black">Bulk SMS API</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Send through WMPC without exposing your upstream provider. Live sending is disabled until WMPC completes provider, compliance and operational onboarding.</p></div>
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><strong>Sandbox is validation-only.</strong> It never sends a message, touches a wallet, or reports a delivery. A production key requires an approved developer application, an approved SMS account, an approved sender ID and an enabled service.</div>
    <section><h2 className="text-xl font-extrabold">Authentication &amp; billing</h2><p className="mt-2 text-sm leading-6 text-slate-600">Create, rotate and revoke keys in the <Link className="font-bold text-indigo-700 underline" href="/developer">developer portal</Link>. Send <code>Authorization: Bearer &lt;WMPC key&gt;</code> over HTTPS. Production requests require <code>sms:read</code> and/or <code>sms:write</code>. A quote returns the total in kobo; submit it with an idempotency key. The WMPC wallet is debited once when a campaign is reserved. Unknown outcomes are never automatically resent or refunded.</p></section>
    <section><h2 className="text-xl font-extrabold">Endpoints</h2><div className="mt-3 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Method &amp; path</th><th>Scope</th><th>Purpose</th></tr></thead><tbody className="divide-y divide-slate-100">{[
      ['POST /api/v1/sms-api/sandbox/validate', 'sms:read', 'Sandbox-only encoding and recipient validation; no delivery'],
      ['GET, POST /api/v1/sms-api/account', 'read / write', 'View or request SMS access review'],
      ['GET /api/v1/sms-api/balance', 'sms:read', 'Existing WMPC wallet balance'],
      ['POST /api/v1/sms-api/quote', 'sms:read', 'Recipient, segment and cost estimate'],
      ['POST /api/v1/sms-api/messages', 'sms:write', 'Reserve and queue a campaign; Idempotency-Key required'],
      ['GET /api/v1/sms-api/messages/:id', 'sms:read', 'Own recipient status'],
      ['GET /api/v1/sms-api/campaigns/lookup', 'sms:read', 'Recover own reservation using Idempotency-Key header'],
      ['GET /api/v1/sms-api/campaigns/:id', 'sms:read', 'Own campaign report'],
      ['GET, POST /api/v1/sms-api/sender-ids', 'read / write', 'List or request sender IDs'],
      ['GET, POST /api/v1/sms-api/contacts', 'read / write', 'Manage contacts and recorded promotional consent'],
      ['POST /api/v1/sms-api/contacts/opt-out', 'sms:write', 'Record a promotional opt-out'],
      ['GET /api/v1/sms-api/transactions', 'sms:read', 'SMS-related wallet ledger entries'],
    ].map(([path, scope, purpose]) => <tr key={path}><td className="p-3 font-mono text-xs">{path}</td><td>{scope}</td><td className="pr-3">{purpose}</td></tr>)}</tbody></table></div></section>
    <section><h2 className="text-xl font-extrabold">Examples</h2><p className="mt-2 text-sm leading-6 text-slate-600">Set the environment variables shown below on your server. Persist a unique WMPC_IDEMPOTENCY_KEY for each campaign before sending. Keep the same key when retrying a request whose outcome is uncertain; generate a new one only for a new campaign. These examples submit real messages only when production access is configured.</p><h3 className="mt-5 font-bold">JavaScript / Node.js</h3><pre className={code}><code>{js}</code></pre><h3 className="mt-5 font-bold">Python</h3><pre className={code}><code>{python}</code></pre><h3 className="mt-5 font-bold">PHP</h3><pre className={code}><code>{php}</code></pre></section>
    <section><h2 className="text-xl font-extrabold">Recover an uncertain submission</h2><p className="mt-2 text-sm leading-6 text-slate-600">If the submission response is lost, look it up with the original <code>Idempotency-Key</code> header. Lookup does not submit or charge and can recover a committed reservation even when its scheduled time has passed or SMS access is suspended. A <code>found: false</code> result only means no committed reservation was found at that moment: the original request might still arrive. Keep the same key and original payload for retries; never create a new key just because lookup found nothing.</p><pre className={code}><code>{recovery}</code></pre></section>
    <section><h2 className="text-xl font-extrabold">Delivery and restrictions</h2><p className="mt-2 text-sm leading-6 text-slate-600">A campaign is queued after reservation. Provider acceptance, sent and delivered are distinct; poll message or campaign status for updates. A failed status alone does not prove the provider did not charge. Provider webhooks and outbound customer delivery webhooks are not yet enabled; authenticated polling is used. Promotional sends require recorded consent and respect opt-outs and the 08:00–20:00 WAT window.</p></section>
  </main>;
}
