'use client';

import Link from 'next/link';
import { useState } from 'react';
import { installationUse } from '../../../../../../sdk/typescript/src/licensing';
import ref from './reference.json';
import styles from './guide.module.css';

const sections = [
  ['start', 'Quickstart'],
  ['sandbox', 'Decision simulator'],
  ['sdk', 'Installation SDKs'],
  ['auth', 'Request signing'],
  ['reference', 'Endpoint reference'],
  ['webhooks', 'Webhooks'],
  ['errors', 'Error recovery'],
  ['changes', 'Changelog'],
];

function Layers() {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 210" className={styles.art}>
      <defs>
        <linearGradient id="tile" x2="1" y2="1">
          <stop stopColor="#988aff" />
          <stop offset="1" stopColor="#5130ca" />
        </linearGradient>
        <path
          id="plate"
          d="M60 65 Q48 58 60 51 L138 10 Q150 4 162 10 L240 51 Q252 58 240 65 L162 106 Q150 112 138 106Z"
        />
        <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#cec8f5" />
        </pattern>
      </defs>
      <rect width="300" height="210" fill="url(#dots)" />
      <g stroke="#9687ed">
        <use href="#plate" y="89" fill="#ded8ff" />
        <use href="#plate" y="82" fill="#fafaff" />
        <use href="#plate" y="54" fill="#b8acff" />
        <use href="#plate" y="46" fill="#e8e5ff" />
      </g>
      <use href="#plate" y="22" fill="#4631a4" />
      <use href="#plate" y="14" fill="url(#tile)" />
      <g transform="translate(150 72) scale(1 .57) rotate(-30)" fill="none" stroke="white" strokeWidth="10">
        <circle cx="-24" r="19" />
        <path d="M-5 0H48 M24 0v18 M41 0v13" />
      </g>
      <path stroke="#7363d2" strokeDasharray="3 4" d="M54 74v68m192-68v68m-96-17v65" />
    </svg>
  );
}

function Code({ text, label }: { text: string; label: string }) {
  const [feedback, setFeedback] = useState('Copy');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback('Copied');
    } catch {
      setFeedback('Select text to copy');
    }
  }
  return (
    <div className={styles.code}>
      <div>
        {label}
        <button type="button" onClick={copy} aria-live="polite">
          {feedback}
        </button>
      </div>
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  );
}

const outcomes = {
  allow: 'Allow use on this installation only. Check support and updates separately.',
  deny: 'Do not allow use. Show the owner the current status and renewal options.',
  unavailable: 'No verified decision. Do not grant access or treat the license as revoked.',
};
function Simulator() {
  const [scenario, setScenario] = useState('Active');
  const active = scenario === 'Active';
  const status = scenario === 'Outage' ? 503 : 200;
  const body =
    status === 503
      ? { success: false, error: { code: 'DECISION_UNAVAILABLE' } }
      : {
          success: true,
          data: {
            productId: ref.productId,
            licenseId: ref.licenseId,
            status: active ? 'ACTIVE' : 'EXPIRED',
            use: { allowed: active },
            activation: { bindingValid: active },
          },
        };
  const result = installationUse(status, body, ref);
  return (
    <section id="sandbox">
      <h2>Decision simulator</h2>
      <p>
        Choose a synthetic response to <code>/installations/check</code>. This runs locally, without
        credentials or network requests.
      </p>
      <div className={styles.switch} role="group" aria-label="Response fixture">
        {['Active', 'Expired', 'Outage'].map((name) => (
          <button key={name} aria-pressed={scenario === name} onClick={() => setScenario(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.result} role="status">
        <strong>{result}</strong> {outcomes[result]}
      </div>
      <Code key={scenario} label={`HTTP ${status} · Response excerpt`} text={JSON.stringify(body, null, 2)} />
      <details>
        <summary>TypeScript decision reader</summary>
        <p>
          Pass the fresh response and the expected product and license IDs from pairing. This helper does not
          send or sign requests.
        </p>
        <Code label="licensing.ts" text={ref.helper} />
      </details>
    </section>
  );
}

function SdkExamples() {
  const [language, setLanguage] = useState<keyof typeof ref.examples>('TypeScript');
  const example = ref.examples[language];
  return (
    <section id="sdk">
      <h2>Installation SDKs</h2>
      <p>
        Choose a server-side example from the SDK source tree. Each client uses an installation signer, not a
        customer login.
      </p>
      <div className={styles.switch} role="group" aria-label="SDK language">
        {(Object.keys(ref.examples) as (keyof typeof ref.examples)[]).map((name) => (
          <button key={name} aria-pressed={language === name} onClick={() => setLanguage(name)}>
            {name}
          </button>
        ))}
      </div>
      <p aria-live="polite">{example.runtime}</p>
      <Code key={language} label={example.path} text={example.code} />
      <details>
        <summary>Configure and use the client</summary>
        <p>
          Replace this synthetic configuration with your trusted deployment settings. Set host to the
          canonical ASCII hostname, or omit it for a device.
        </p>
        <Code
          label="Installation configuration"
          text={JSON.stringify(
            {
              origin: 'https://licenses.example.invalid',
              tenantId: 7,
              productId: ref.productId,
              installationId: '33000000-3333-4333-8333-333333333333',
              publicKey: '<installation public key>',
              environment: 'STAGING',
              host: 'shop.example.invalid',
            },
            null,
            2,
          )}
        />
        <p>
          Call <code>{language === '.NET' ? 'Descriptor()' : 'descriptor()'}</code> and have the owner enter
          its fields in My Licenses. Pass the returned JSON object to{' '}
          <code>{language === '.NET' ? 'Pair' : 'pair'}</code> with a new UUID. Persist the binding and
          replace the example version with the version actually installed.
        </p>
        <p>
          Only allow use on an explicit allow. Support and updates are separate booleans on a valid decision.
          Never convert unavailable to an offline grant.
        </p>
        <p>
          To download an eligible update, pass the binding, installed version and independently pinned Windels
          public key to <code>{example.download}</code>. It checks the signed manifest, size and digest, but
          never installs the bytes. Check your own dependencies before upgrading.
        </p>
        <p>
          Call <code>{language === '.NET' ? 'ReleaseAsync' : 'release'}</code> with the binding, reason and a
          new UUID to free a seat. On uncertain results reconcile with My Licenses. Never embed an owner
          session or a shared private key in a plugin.
        </p>
      </details>
    </section>
  );
}

function Reference() {
  const [query, setQuery] = useState('');
  const matches = ref.operations.filter((op) =>
    `${op.title} ${op.method} ${ref.base}${op.path} ${op.auth} ${op.notes}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section id="reference">
      <h2>Endpoint reference</h2>
      <p>
        Base path: <code>{ref.base}</code>. Replace path variables and angle-bracket placeholders. POST bodies
        are JSON.
      </p>
      <input
        type="search"
        aria-label="Search licensing endpoints"
        placeholder="Search by path, method, purpose or identity…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p role="status">
        {matches.length} of {ref.operations.length} endpoints
      </p>
      {!matches.length && <button onClick={() => setQuery('')}>Clear search</button>}
      {matches.map((op) => (
        <details key={op.id} open={matches.length === 1}>
          <summary>
            <span className={styles.verb}>{op.method}</span> {op.title}
          </summary>
          <code>
            {ref.base}
            {op.path}
          </code>
          <p>
            <b>{op.auth}</b> · HTTP {op.status}
          </p>
          <p>{op.notes}</p>
          {op.body && <Code label="Request body" text={JSON.stringify(op.body, null, 2)} />}
        </details>
      ))}
    </section>
  );
}

export default function Guide() {
  return (
    <div className={styles.guide}>
      <header>
        <div>
          <Link href="/developer">
            <b>WMPC</b> / Developers
          </Link>
          <Link href="/developer/api">API docs ↗</Link>
        </div>
      </header>
      <div className={styles.layout}>
        <nav aria-label="Licensing guide">
          <b>
            Licensing <span>v1</span>
          </b>
          {sections.map(([id, title]) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
          <Link href="/support">Get support ↗</Link>
        </nav>
        <main>
          <div className={styles.hero}>
            <div>
              <small>Developer guide &nbsp; / &nbsp; v1 preview</small>
              <h1>Licensing API</h1>
              <p>
                Connect your software to WMPC, bind a license to an installation and check what the customer
                can use.
              </p>
              <a href="#sandbox">Try simulator →</a>
              <a href="#reference">View endpoints</a>
            </div>
            <Layers />
          </div>
          <section id="start">
            <h2>Quickstart</h2>
            <p>
              Use an enrolled test product and a test owner in the same tenant. This preview is for
              development only, not production enrollment.
            </p>
            <ol>
              {[
                [
                  'Prepare the installation',
                  'Generate an installation UUID and an Ed25519 key pair locally. Share only the raw 32-byte public key as unpadded base64url, the UUID, environment, version and site host.',
                ],
                [
                  'Pair with the owner',
                  'In the owner session, verify the license and create a pairing for the approved target. Return the pairing ID and challenge to that installation, never the license key or owner token.',
                ],
                [
                  'Activate and check',
                  'Sign the activation within five minutes. Save the activation ID. Check use on the server before enabling access. Release the seat before moving to another host.',
                ],
              ].map(([title, copy]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </li>
              ))}
            </ol>
          </section>
          <Simulator />
          <SdkExamples />
          <section id="auth">
            <h2>Request signing</h2>
            <p>
              Use HTTPS, Content-Type: application/json for request bodies and a numeric X-Tenant-ID. Public
              plan reads need no token. Owner calls require an owner bearer JWT. Developer API keys cannot
              substitute for either owner consent or installation proof.
            </p>
            <p>
              Send a UUID Idempotency-Key on every POST except owner verification. For an identical retry,
              keep the key and body but sign again with a fresh nonce. On dual routes choose one identity.
            </p>
            <p>
              For installation requests, serialize once. Content-Digest uses standard base64 of the SHA-256
              hash of those exact bytes. Use the pairing UUID as keyid for activation and the activation UUID
              afterward. Use Unix seconds, a lifetime of 1–60 seconds and a fresh 22–64 character base64url
              nonce.
            </p>
            <Code
              label="Header template"
              text={
                'Content-Digest: sha-256=:<digest>:\nSignature-Input: sig1=("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key");created=<created>;expires=<expires>;nonce="<nonce>";keyid="<uuid>";alg="ed25519"\nSignature: sig1=:<base64 signature>:'
              }
            />
            <p>
              Sign the UTF-8 lines below with Ed25519, joined by LF without a trailing newline. Use the
              configured public origin plus exact request path and query. The last value is everything after
              sig1= in Signature-Input.
            </p>
            <Code
              label="Signature base"
              text={
                '"@method": POST\n"@target-uri": <absolute URI>\n"content-digest": sha-256=:<digest>:\n"x-tenant-id": <tenant>\n"idempotency-key": <uuid>\n"@signature-params": <parameters>'
              }
            />
          </section>
          <Reference />
          <section id="webhooks">
            <h2>Licensing webhooks</h2>
            <p>
              Development pilot only. A vendor with publishing permission can subscribe to approved events in
              Product licensing → Webhooks. An operator must first approve the product, receiver and topics.
              Customer notices and general developer webhooks are separate.
            </p>
            <p>
              Pin the subscription ID, public key, key version and scope from the seller workspace. Accept
              HTTPS POST only. Verify the Ed25519 signature over the timestamp, a period, the decimal key
              version, another period and the exact UTF-8 request body. Never reserialize the JSON first.
            </p>
            <details>
              <summary>TypeScript receiver verification</summary>
              <Code label="webhook.ts" text={ref.receiver} />
            </details>
            <p>
              For a verified VERIFY request return a 2xx response with the challenge in the X-WMPC-Challenge
              header. No license events are queued before verification. After key rotation, replace the pinned
              verification key and version.
            </p>
            <p>
              For other topics, record the subscription and delivery IDs atomically with your work before
              returning 2xx. Expect duplicates. Ignore older sequences for the same license and recheck
              current rights online. Topic filters can leave gaps. Never grant access from an event.
            </p>
            <p>
              Delivery is at least once with bounded attempts, not guaranteed receipt. Timeouts and non-2xx
              responses retry after 1, 5, 15 and 60 minutes. After five attempts, use the failure queue to
              redeliver. Manual replays keep the same delivery ID.
            </p>
          </section>
          <section id="errors">
            <h2>Error recovery</h2>
            <p>
              <b>401 / 409</b> — Check identity, clock and exact bytes. For REPLAY use fresh proof. Reconcile
              other conflicts before retrying.
            </p>
            <p>
              <b>410</b> — Start a new pairing or request a new download grant. Never reuse a consumed grant.
            </p>
            <p>
              <b>429 / 503</b> — Honor Retry-After and use bounded backoff with jitter. A timeout is not a
              license decision. Never log tokens, keys, grants or signed requests.
            </p>
            <p>
              Use, support and updates can expire separately. Send the owner to{' '}
              <Link href="/library/licenses">My Licenses</Link> to renew, then check again.
            </p>
          </section>
          <section id="changes">
            <h2>Changelog</h2>
            <p>
              <b>13 December 2026 · v1 preview</b> — Online installation clients for TypeScript,
              PHP/WordPress, Python, Java and .NET. No listed operations are deprecated.
            </p>
            <p>
              External licensing webhooks are limited to the development pilot. No offline lease is supported.
              A saved response cannot authorize future use.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
