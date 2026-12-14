'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { installationUse } from '../../../../../../sdk/typescript/src/licensing';
import Bundle from './Bundle';
import { catalogue, type Language } from './packages';
import ref from './reference.json';
import styles from './guide.module.css';

const sections = [
  ['sdk', 'Installation SDKs'],
  ['start', 'Quickstart'],
  ['sandbox', 'Decision simulator'],
  ['auth', 'Request signing'],
  ['reference', 'Endpoint reference'],
  ['webhooks', 'Webhooks'],
  ['errors', 'Troubleshooting'],
  ['changes', 'Changelog'],
];

function Navigation() {
  const [active, setActive] = useState('sdk');
  useEffect(() => {
    const targets = sections.map(([id]) => document.getElementById(id));
    const update = () => {
      const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1;
      const past = targets.filter((el) => el && el.getBoundingClientRect().top < 120);
      setActive(bottom && window.scrollY > 0 ? 'changes' : (past.at(-1)?.id ?? 'sdk'));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <nav aria-label="Licensing guide">
      <b>
        Licensing <span>v1</span>
      </b>
      {sections.map(([id, title]) => (
        <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}>
          {title}
        </a>
      ))}
      <Link href="/support">Get support ↗</Link>
    </nav>
  );
}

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

function Code({ text, label, filename }: { text: string; label: string; filename?: string }) {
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
        <span>{label}</span>
        {filename && (
          <a
            download={filename}
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
            aria-label={`Download ${filename}`}
          >
            Download example ↓
          </a>
        )}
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
  const active = scenario === 'Active' || scenario === 'Use only';
  const [showRequest, setShowRequest] = useState(false);
  const check = ref.operations.find((op) => op.id === 'check')!;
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
            support: { allowed: scenario === 'Active' },
            updates: { allowed: scenario === 'Active' },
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
        {['Active', 'Use only', 'Expired', 'Outage'].map((name) => (
          <button key={name} aria-pressed={scenario === name} onClick={() => setScenario(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.result} role="status">
        <strong>{result}</strong>{' '}
        {scenario === 'Use only' ? 'Allow use, but do not offer support or updates.' : outcomes[result]}
      </div>
      <div className={styles.switch} role="group" aria-label="Example message">
        <button type="button" aria-pressed={showRequest} onClick={() => setShowRequest(true)}>
          Request
        </button>
        <button type="button" aria-pressed={!showRequest} onClick={() => setShowRequest(false)}>
          Response
        </button>
      </div>
      {showRequest ? (
        <Code
          key="request"
          label={`${check.method} ${ref.base}${check.path}`}
          text={JSON.stringify(check.body, null, 2)}
        />
      ) : (
        <Code
          key={scenario}
          label={`HTTP ${status} · Response excerpt`}
          text={JSON.stringify(body, null, 2)}
        />
      )}
      {showRequest && (
        <p>
          Body only. A live call requires <a href="#auth">installation proof</a>. Changing scenarios changes
          the response, not the request.
        </p>
      )}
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
  // The static guide is readable before hydration, but SDK changes need React.
  const [ready, setReady] = useState(false);
  const [language, setLanguage] = useState<Language>('TypeScript');
  useEffect(() => {
    // Preserve only a public SDK slug across reloads and locale-provider remounts.
    const readLanguage = () => {
      const id = new URLSearchParams(window.location.search).get('sdk');
      setLanguage(
        (Object.keys(catalogue) as Language[]).find((name) => catalogue[name].id === id) ?? 'TypeScript',
      );
    };
    readLanguage();
    setReady(true);
    window.addEventListener('popstate', readLanguage);
    return () => window.removeEventListener('popstate', readLanguage);
  }, []);
  function choose(name: Language) {
    const url = new URL(window.location.href);
    url.searchParams.set('sdk', catalogue[name].id);
    window.history.replaceState(null, '', url);
    setLanguage(name);
  }
  const example = ref.examples[language];
  const sdk = catalogue[language];
  const version = language === 'Python' ? ref.release.wheelVersion : ref.release.version;
  return (
    <section id="sdk">
      <div className={styles.heading}>
        <h2>Installation SDKs</h2>
        <a href="#changes">Release history ↗</a>
      </div>
      <p>
        Choose your server runtime. All five clients sign requests with an installation key, not a customer
        login.
      </p>
      <div className={styles.languages} role="group" aria-label="SDK language">
        {(Object.keys(catalogue) as Language[]).map((name) => (
          <button
            type="button"
            disabled={!ready}
            key={name}
            aria-pressed={language === name}
            onClick={() => choose(name)}
          >
            <span aria-hidden="true" data-id={catalogue[name].id}>
              {catalogue[name].mark}
            </span>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.package}>
        <div aria-live="polite">
          <div className={styles.identity}>
            <h3>{sdk.name}</h3>
            <span>
              {sdk.format} · {version}
            </span>
            <b>Unpublished</b>
          </div>
          <p>{example.runtime}</p>
        </div>
        <Code
          key={language}
          label={
            language === '.NET' ? 'Install from a verified native bundle' : 'Use a verified local package'
          }
          text={sdk.install}
        />
        <p>{sdk.note}</p>
        <Bundle language={language} />
      </div>
      <details>
        <summary>Run {language} in the local sandbox</summary>
        <p>
          Use a clean, non-root Linux x64 development checkout. These commands test the source clients, not an
          uploaded package. Install backend dependencies and generate the Prisma client first. Do not use
          production settings or dotenv files.
        </p>
        <p>{sdk.setup}</p>
        <p>
          For guided checks, run <code>npm run -s license:dashboard</code> from <code>backend/</code> with
          OpenSSL installed. Open port 4173 at <code>/?sdk={sdk.id}#integration</code>. Start the five-minute
          run, follow each check and download the diagnostic report before ending the session.
        </p>
        <p>
          To track checks for a test application, start at <code>/?sdk={sdk.id}#applications</code> on the
          same dashboard instead. Register a synthetic product configuration, run its checks and end the
          session to verify cleanup. Reviews are temporary and cannot grant production access.
        </p>
        <Code
          key={sdk.id}
          label="Repository root · two independent runs"
          text={`cd backend\nnpm run -s license:sandbox -- sdk-${sdk.id}\nnpm run -s license:sandbox -- https-${sdk.id}`}
        />
        <p>
          For all five clients, run <code>npm run -s license:conformance</code> from <code>backend/</code>{' '}
          after preparing every runtime.
        </p>
        <p>
          The first run injects a test transport. The second uses local HTTPS and requires OpenSSL. Check for
          exit zero, the requested name in <code>passed</code>, <code>reset: true</code> and{' '}
          <code>productionAuthorized: false</code>. <a href="#errors">Diagnose failures</a>.
        </p>
      </details>
      <Code
        key={example.path}
        label={example.path}
        filename={example.path.split('/').at(-1)}
        text={example.code}
      />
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

const issues = {
  '401 · Invalid proof':
    'Compare the clock, tenant, request URL and exact signed bytes. Use the pairing ID at activation and the activation ID afterward.',
  '409 · Conflict or replay':
    'For REPLAY sign again with a fresh nonce, keeping the same body and idempotency key. For a seat conflict, check activation history before releasing or replacing a binding.',
  '410 · Expired or consumed':
    'Start a new pairing for an expired challenge. For interrupted downloads, reconcile history before requesting a new grant. Never reuse a consumed grant.',
  '429 / 503 · Temporarily unavailable':
    'Honor Retry-After. Use bounded backoff with jitter. Do not infer a denial or grant offline access.',
  'Package checksum mismatch':
    'Stop installation. Confirm the exact version and trusted manifest digest with the build owner. Replace the whole bundle before trying again.',
  CHECK_VECTORS_AND_BUILD:
    'Rebuild the runners and run npm run licensing-sdk:check in backend. A missing or skipped client does not count as a pass.',
  CHECK_RUNTIME_AND_WORKER:
    'Confirm the runtime link or Python virtual environment works without shell settings. Rebuild the Java and .NET runners after source changes.',
  CHECK_LOCAL_STORAGE:
    'Check the embedded PostgreSQL dependency, migrations, loopback queue and temporary directory permissions.',
  CHECK_HTTPS_AND_LIFECYCLE:
    'Compare the sdk and https scenarios for the same language. Check OpenSSL and runtime trust settings. Never disable certificate verification.',
  RESET_NOT_CONFIRMED:
    'Check whether provisioning started. If it did, confirm that temporary storage and worker processes were removed before retrying.',
};

function Diagnostics() {
  const [issue, setIssue] = useState<keyof typeof issues>('401 · Invalid proof');
  return (
    <section id="errors">
      <h2>Troubleshooting</h2>
      <p>
        Choose the status or diagnostic from your run. Never paste license keys, signed requests or session
        tokens into support reports.
      </p>
      <label>
        Integration issue
        <select value={issue} onChange={(event) => setIssue(event.target.value as keyof typeof issues)}>
          {Object.keys(issues).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      </label>
      <div className={styles.result} role="status">
        {issues[issue]}
      </div>
      <p>
        Use, support and updates can expire separately. Send the owner to{' '}
        <Link href="/library/licenses">My Licenses</Link> to renew, then check again.
      </p>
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
        <Navigation />
        <main>
          <div className={styles.hero}>
            <div>
              <small>Developer guide &nbsp; / &nbsp; v1 preview</small>
              <h1>Licensing API</h1>
              <p>
                Connect your software to WMPC, bind a license to an installation and check what the customer
                can use.
              </p>
              <a href="#sdk">Explore SDKs →</a>
              <a href="#sandbox">Try simulator</a>
            </div>
            <Layers />
          </div>
          <SdkExamples />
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
          <Diagnostics />
          <section id="changes">
            <h2>Changelog</h2>
            {ref.release.history.map((entry) => (
              <div key={entry.version}>
                <h3>SDK {entry.version} · Release candidate</h3>
                <p>{entry.summary}</p>
                <p>{entry.upgrade}</p>
              </div>
            ))}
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
