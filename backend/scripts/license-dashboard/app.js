const $ = (id) => document.getElementById(id);
const paths = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  acceptance: 'M8 5H4v16h16V5h-4M8 3h8v4H8zM8 14l3 3 5-6',
  readiness: 'M12 3 4 6v6c0 4 4 8 8 9 4-1 8-5 8-9V6zM8 12l3 3 5-6',
  registry: 'M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
  applications: 'M4 5h16v14H4zM4 10h16M9 10v9',
  integration: 'M4 4h16v16H4zM8 12l3 3 5-6',
  products: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  licenses: 'M14 13a6 6 0 1 0-3-3L2 19v3h4l2-2v-2h2zM17 7h.01',
  installations: 'M2 4h20v13H2zM8 21h8M12 17v4',
  playground: 'm7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  webhooks: 'M9 7a4 4 0 1 1 7-1M11 9l-5 8M4 13a4 4 0 1 0 6 4h8M15 20a4 4 0 1 0 1-7l-4-7',
  time: 'M3 6v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  guide: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  flask: 'M9 3h6M10 3v6L4 19q-1 2 1 2h14q2 0 1-2L14 9V3M8 13h8',
  next: 'm9 6 6 6-6 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  menu: 'M3 5h18M3 12h18M3 19h18',
  plus: 'M5 12h14M12 5v14',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8z',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  log: 'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
};
function icon(name, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
}
const pages = {
  overview: ['Sandbox overview', 'Manage your test environment and explore the licensing lifecycle.'],
  applications: ['Applications', 'Manage test products, SDK configurations and sandbox reviews.'],
  acceptance: ['Acceptance desk', 'Compare the candidate and verify reviewer evidence on this device.'],
  readiness: ['Release readiness', 'Review evidence, owner decisions and rollback requirements.'],
  registry: ['Registry lab', 'Coordinate a disposable application review across roles.'],
  integration: ['Integration checks', 'Test a source SDK against a disposable licensing server.'],
  products: ['Test products', 'Configure the synthetic product and plan used for test purchases.'],
  licenses: ['Licenses', 'Verify, renew or revoke the current test license.'],
  installations: ['Installations', 'Pair, check and release numbered test devices.'],
  playground: ['API playground', 'Run preset requests against the sandbox licensing API.'],
  webhooks: ['Webhook inspector', 'Inspect signed events and simulate delivery failures.'],
  time: ['Time simulator', 'Advance entitlement windows without changing the security clock.'],
  activity: ['Activity log', 'Review the last 12 workspace operations and their redacted responses.'],
};
const tools = {
  playground: ['Try API requests and inspect responses.', ''],
  webhooks: ['Test signed events and delivery retries.', 'green'],
  time: ['Simulate expiry and test renewals.', 'orange'],
};
// Embedded previews may block storage. Keep the handle in memory there.
function handle(resume = false) {
  const fresh = crypto.randomUUID();
  try {
    const existing = resume && sessionStorage.getItem('windels.lab');
    if (existing) return existing;
    sessionStorage.setItem('windels.lab', fresh);
  } catch {
    /* Reload starts a new workspace when storage is disabled. */
  }
  return fresh;
}
let token = handle(true);
let session = null,
  busy = false,
  connected = false,
  page = 'overview',
  toast,
  answer;
const safe = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
const pretty = (str) =>
  safe(
    str
      ?.replaceAll('_', ' ')
      .toLowerCase()
      .replace(/^./, (s) => s.toUpperCase()),
  );
const tag = (text, color = '') => `<span class="badge ${color}">${safe(text)}</span>`;
const glyph = (name, color = '') => `<span class="ico ${color}">${icon(name, 22)}</span>`;
const btn = (text, command, kind = '') =>
  `<button class="${kind}" data-command="${command}">${text}</button>`;
const nav = (id, text) => `<a class="btn" href="#${id}">${text}${icon('arrow', 15)}</a>`;
const time = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const section = (heading, content, extra = '') =>
  `<section><div class="row between sectionhead"><h2>${heading}</h2>${extra}</div>${content}</section>`;
const raw = (obj) => `<pre>${safe(JSON.stringify(obj, null, 2))}</pre>`;
const blank = (i, title, hint) =>
  `<div class="empty">${glyph(i)}<div><b>${title}</b><p>${hint}</p></div></div>`;
const empty = (i, title, hint) => `<div class="card table">${blank(i, title, hint)}</div>`;
const select = (id, label, values) =>
  `<label>${label}<select id="${id}">${values.map(([key, value]) => `<option value="${key}">${value}</option>`).join('')}</select></label>`;
function notice(message, loading = false) {
  clearTimeout(toast);
  $('notice').textContent = message;
  $('notice').className = loading ? 'busy' : '';
  if (!loading)
    toast = setTimeout(() => {
      $('notice').textContent = '';
    }, 5400);
}
function dialog(title, message, label) {
  $('question').textContent = title;
  $('message').textContent = message;
  $('confirm').hidden = !label;
  $('confirm').textContent = label || '';
  $('cancel').textContent = label ? 'Cancel' : 'Close';
  $('modal').showModal();
  return new Promise((resolve) => (answer = resolve));
}
$('confirm').onclick = () => $('modal').close('yes');
$('cancel').onclick = () => $('modal').close('no');
$('modal').onclose = () => {
  answer?.($('modal').returnValue === 'yes');
  $('modal').returnValue = '';
};
$('docs').innerHTML = icon('guide') + 'Quick guide';
$('docs').setAttribute('aria-label', 'Quick guide');
$('docs').onclick = () =>
  dialog(
    'Quick guide',
    'Choose Applications to register a test product and request a simulated review. Choose Integration checks to test one prepared SDK over local HTTPS. Download the report before resetting or ending.\n\nFor manual testing:\n1. Create a workspace to issue a license for one synthetic product. This starts a five-minute session with 60 console commands. Most actions also run an inspection.\n\n2. Activate a device, advance past the use period, then renew and check the same device. Renewals use test funds only.\n\n3. Inspect signed deliveries or simulate a failed receiver. No external messages are sent.\n\nReset clears the current workspace without restarting the timer. End session stops the disposable environment.',
  );
$('badge').innerHTML = icon('flask', 15) + 'Sandbox';
$('menu').innerHTML = icon('menu', 21);
$('arrow').innerHTML = icon('next', 14);
function menu(open) {
  $('rail').classList.toggle('open', open);
  $('scrim').hidden = !open;
  $('menu').setAttribute('aria-expanded', String(open));
  if (open) $('nav').querySelector('a').focus();
}
$('menu').onclick = () => menu(true);
$('scrim').onclick = () => menu(false);
$('rail').onclick = () => menu(false);
onkeydown = (e) => {
  if (e.key === 'Escape') menu(false);
};
function setup() {
  return `<div class="hero"><div class="eyebrow inline">${icon('bolt', 16)}Quick setup</div><h2>Create a test workspace</h2><p>Use a simulated purchase to issue a license. No real charges.</p><form id="setup" class="controls">${select(
    'slots',
    'Activation slots',
    Array.from({ length: 5 }, (_, i) => [i + 1, `${i + 1} slot${i ? 's' : ''}`]),
  )}<label>License days<input id="days" type="number" min="1" max="365" required value="30"></label><button class="primary">${icon('plus', 17)}Create workspace</button></form>${page === 'overview' ? `<a class="inline guided-link" href="#integration">Run guided SDK checks ${icon('arrow', 16)}</a>` : ''}</div>`;
}
function toolCards() {
  return section(
    'Testing tools',
    `<div class="grid">${Object.entries(tools)
      .map(
        ([id, [hint, color]]) =>
          `<a class="tool" href="#${id}"><div class="row between">${glyph(id, color)}${icon('arrow', 18)}</div><h3>${pages[id][0]}</h3><p>${hint}</p></a>`,
      )
      .join('')}</div>`,
  );
}
function activity(limit = 12) {
  const items = session?.history.slice(0, limit) ?? [];
  if (!items.length)
    return empty('activity', 'No activity yet', 'Workspace actions will appear here once you start testing.');
  return `<div class="card table">${items.map(({ command, time: stamp, result }, i) => `<div class="line"><code>${safe(command)}</code>${tag(result.error || (result.guide?.failed ? 'Failed' : 'Completed'), result.error || result.guide?.failed ? 'bad' : 'ok')}<span class="spacer"></span><span class="muted clock">${time(stamp)}</span><button class="plain" data-detail="${i}">Details ${icon('next', 14)}</button></div>`).join('')}</div>`;
}
function summary() {
  const s = session.snapshot,
    d = s.decision;
  return (
    `<div class="card"><div class="row between"><div><div class="eyebrow">Test license</div><h2>Licensed software</h2></div>${tag(pretty(d.status), d.status === 'ACTIVE' ? 'ok' : ['EXPIRED', 'REVOKED'].includes(d.status) ? 'bad' : '')}</div>
 <div class="row summary"><span>${d.activation.used} of ${d.activation.limit} slots used</span><span>·</span><span>₦${safe(s.testNGN)} test balance</span><span class="spacer"></span>${btn('Verify license', 'verify')}${page === 'overview' ? nav('installations', 'Manage devices') : btn('Revoke license', 'revoke', 'danger')}</div></div>` +
    section(
      'Entitlements',
      `<div class="grid">${[
        ['use', 'License use'],
        ['support', 'Support'],
        ['updates', 'Software updates'],
      ]
        .map(
          ([key, label]) =>
            `<div class="card"><div class="row between"><b>${label}</b>${tag(d[key].allowed ? 'Allowed' : 'Inactive', d[key].allowed ? 'ok' : '')}</div><div class="metric">${d[key].daysRemaining === null ? 'Not included' : d[key].daysRemaining + ' days'}</div><p>${d[key].daysRemaining === null ? 'Available as an add-on' : 'Remaining coverage'}</p><div class="actions">${btn('Add 30 days · ₦5', 'renew ' + (key === 'updates' ? 'update' : key))}</div></div>`,
        )
        .join('')}</div>`,
    )
  );
}
function products() {
  const { days, slots } = session.plan;
  return `<div class="card"><div class="row">${glyph('products')}<h2>Licensed software</h2>${tag('Test product')}</div><p>One synthetic product · ₦49 simulated purchase · ${days} days of use · ${slots} activation slot${slots === 1 ? '' : 's'}</p><p>Includes 12 months of support. Update coverage is sold separately. Reset the workspace to choose another plan without rewriting the original terms.</p><div class="actions">${nav('licenses', 'View license')}</div></div>`;
}
function installations() {
  const s = session.snapshot;
  return `<div class="card table">${Array.from({ length: 6 }, (_, i) => {
    const n = i + 1,
      on = s.devices.includes(n);
    return `<div class="line">${glyph('installations', on ? 'green' : 'blue')}<b>Device ${n}</b>${tag(on ? 'Paired' : 'Not paired', on ? 'ok' : '')}<span class="spacer"></span><div class="actions">${on ? btn('Check', 'check ' + n) + btn('Release', 'release ' + n) : btn('Activate', 'activate ' + n)}</div></div>`;
  }).join('')}</div>`;
}
function webhooks() {
  return (
    `<div class="card"><h2>Simulated receiver</h2><p>Activate, release or revoke to queue events. Process up to 10 at a time. A failed delivery returns 503, then waits for a retry.</p><div class="actions">${btn('Deliver events', 'hooks ok', 'primary')}${btn('Simulate failure', 'hooks fail')}${btn('Retry queued', 'hooks retry')}</div></div>` +
    section(
      'Delivery attempts',
      `<div class="card table">${session.events.map((e) => `<div class="line"><code>${safe(e.topic)}</code>${tag(e.status, e.status === 200 ? 'ok' : 'bad')}${tag(e.verified ? 'Signature verified' : 'Invalid signature', e.verified ? 'green' : 'bad')}<span class="spacer"></span><span class="muted">${time(e.time)}</span></div>`).join('')}</div>`,
    )
  );
}
function simulator() {
  const { elapsed, decision: d } = session.snapshot;
  return `<div class="card"><h2>${elapsed} days simulated</h2><p>${d.use.daysRemaining} days of use remaining. Advance all finite rights together, up to 3,650 days. Payment timestamps and authentication stay on real time.</p><form id="advance" class="controls"><label>Days to advance<input id="jump" type="number" min="1" max="${3650 - elapsed}" value="1" required></label><button class="primary">Advance time</button></form><div class="actions">${nav('licenses', 'Review entitlements')}</div></div>`;
}
const presets = [
  ['verify', 'POST /verify'],
  ['activate', 'POST /activations'],
  ['check', 'POST /installations/check'],
  ['release', 'POST /activations/:id/deactivate'],
];
function playground() {
  const last = session.history.find((it) => presets.some(([name]) => it.command.split(' ')[0] === name));
  return (
    `<div class="card"><h2>Request</h2><p>The sandbox supplies the buyer, test key and installation signature. No credentials are needed.</p><form id="api" class="controls">${select('preset', 'Operation', presets)}${select(
      'device',
      'Device',
      Array.from({ length: 6 }, (_, i) => [i + 1, i + 1]),
    )}<button class="primary">Run request ${icon('arrow', 16)}</button></form></div>` +
    section(
      'Last response',
      last ? raw(last) : empty('playground', 'No response yet', 'Run a request to see the redacted result.'),
    )
  );
}
const clients = { typescript: 'TypeScript', python: 'Python', php: 'PHP', java: 'Java', dotnet: '.NET' };
const checkpoints = {
  setup: [
    'Local HTTPS',
    'Reject an untrusted certificate and refuse redirects.',
    'Check OpenSSL and the selected SDK worker build.',
  ],
  activate: [
    'Activation & connectivity',
    'Pair one device, retry activation, verify the event and recover from an outage.',
    'Check pairing, request signing and webhook verification.',
  ],
  expire: [
    'License expiry',
    'Advance beyond the use period. Use should stop while support stays active.',
    'Check the separate use and support windows.',
  ],
  renew: [
    'Renew use · ₦5',
    'Buy 30 simulated days. Use should resume without updates.',
    'Check the use offer and test wallet.',
  ],
  coverage: [
    'Update eligibility',
    'Publish inert version 1.1.0 locally. Confirm no download without coverage.',
    'Check the fixture upload and update entitlement.',
  ],
  updates: [
    'Renew updates · ₦5',
    'Buy 30 simulated days. Reject the wrong signer before granting a download.',
    'Check update coverage and manifest trust.',
  ],
  download: [
    'Verify update',
    'Verify the pinned manifest, size and SHA-256 of the inert download. Never install it.',
    'Check the manifest, grant and downloaded bytes.',
  ],
  release: [
    'Release device',
    'Confirm the old device loses access, the event verifies and the slot reopens.',
    'Check deactivation and event delivery.',
  ],
  recover: [
    'Linked recovery',
    'Pair a replacement, retry a lost reply, then release it. Expect zero occupied slots.',
    'Check replacement links, retry handling and final slot count.',
  ],
};
function integration() {
  const g = session?.guide;
  if (!g && session?.plan)
    return `<div class="card"><h2>Manual workspace active</h2><p>Reset this workspace before starting a guided run. Reset discards your current test data.</p></div>`;
  if (!g)
    return (
      `<div class="hero"><div class="eyebrow inline">${icon('flask', 16)}Guided setup</div><h2>Choose your SDK</h2><p>Run the source client over local HTTPS. Start with one slot, 10 days of use and ₦50 in test funds. Finish within five minutes.</p><form class="controls" id="guided">${select('runtime', 'Prepared runtime', Object.entries(clients))}<button class="primary">Start guided run ${icon('arrow', 16)}</button></form></div>` +
      section(
        'Before you start',
        `<div class="card"><h3>Prepare the worker and OpenSSL</h3><p>Follow the local sandbox instructions in the SDK guide. TypeScript uses the repository dependencies. Other runtimes require separate setup. No customer keys or real payments.</p><code>/developer/licensing/v1#sdk</code></div>`,
      )
    );
  const report = readiness(g);
  const stage = g.failed || g.next;
  const tip = stage && checkpoints[stage];
  const heading = g.failed ? `Stopped at ${tip[0]}` : g.next ? tip[0] : 'Local checks passed';
  const detail = g.failed
    ? tip[2] + ' Save the report and reset to retry.'
    : g.next
      ? tip[1]
      : 'Download the report before ending the session. Run conformance separately for protocol vectors and all five clients.';
  return (
    `<div class="hero"><div class="eyebrow inline">${icon('activity', 16)}${clients[g.language]} · ${g.passed.length} of ${report.checks.length} passed</div><h2>${heading}</h2><p>${detail}</p><div class="controls">${g.next ? btn('Run check ' + icon('arrow', 16), 'step ' + g.next, 'primary') : ''}<button id="report">Download report</button></div></div>` +
    section(
      'Readiness checklist',
      `<div class="card table">${report.checks.map(({ id, status }, i) => `<div class="line"><span class="muted">${String(i + 1).padStart(2, '0')}</span><b>${checkpoints[id][0]}</b><span class="spacer"></span>${tag(status, status === 'Passed' ? 'ok' : status === 'Failed' ? 'bad' : '')}</div>`).join('')}</div>`,
    ) +
    section(
      'Evidence scope',
      `<div class="card"><p>Local source client only. This report excludes request data and credentials. It does not certify your application, package, session cleanup or production deployment.</p><pre>cd backend\nnpm run -s license:conformance</pre></div>`,
    )
  );
}
function readiness(g) {
  const checks = Object.keys(checkpoints).map((id) => ({
    id,
    status: g.passed.includes(id)
      ? 'Passed'
      : g.failed === id
        ? 'Failed'
        : g.next === id
          ? 'Next'
          : 'Pending',
  }));
  return {
    profile: 'installation-v1/guided-https-1',
    environment: 'SANDBOX',
    productionAuthorized: false,
    language: g.language,
    ...(g.product ? { product: g.product, days: g.days } : {}),
    checks,
    localPass: checks.every((c) => c.status === 'Passed'),
    diagnostic: g.failed ? checkpoints[g.failed][2] : null,
  };
}
function downloadReport() {
  const report = readiness(session.guide);
  saveJson(`licensing-${report.language}-checks.json`, report);
}
function saveJson(filename, report) {
  saveText(filename, JSON.stringify(report, null, 2), 'application/json');
}
function saveText(filename, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
let portfolio = null,
  editing = 0,
  review = null;
const productsBySlug = { atlas: 'Atlas · plugin', ledger: 'Ledger · desktop', studio: 'Studio · theme' };
function appForm(app) {
  const options = (items, current) =>
    Object.entries(items)
      .map(
        ([slug, label]) => `<option value="${slug}" ${slug === current ? 'selected' : ''}>${label}</option>`,
      )
      .join('');
  return `<div class="card"><h2>${app ? 'Edit application' : 'Register application'}</h2><p>Use a synthetic name only. Each run creates a fresh copy of the selected test product. No real keys or accounts.</p>
  <form class="controls" id="application"><label>Application slug<input id="slug" required minlength="3" maxlength="24" pattern="[a-z][a-z0-9\\-]{2,23}" title="3–24 lowercase letters, numbers or hyphens, starting with a letter" placeholder="atlas-tools" value="${safe(app?.name ?? '')}"></label>
  <label>Source SDK<select id="language">${options(clients, app?.language)}</select></label><label>Test product<select id="product">${options(productsBySlug, app?.product)}</select></label>
  <label>Trial length<select id="duration">${options({ 7: '7 days', 10: '10 days', 30: '30 days' }, String(app?.days ?? 10))}</select></label>
  <button class="primary">${app ? 'Save configuration' : 'Register'}</button>${app ? '<button type="button" id="cancelEdit">Cancel</button>' : ''}</form>
  ${app ? '<p>Saving creates a new version. Prior checks and approval will no longer count.</p>' : ''}</div>`;
}
function appCard(app) {
  const { id, name, language, product, version, status, history } = app;
  const actions = [];
  const action = (label, op, kind = '') => actions.push(btn(label, `app ${op} ${id}`, kind));
  if (status === 'Submitted') action('Withdraw', 'withdraw');
  else if (status === 'Sandbox approved') action('Revoke approval', 'revoke', 'danger');
  else if (!['Running', 'Archived'].includes(status)) {
    if (status === 'Ready') action('Submit for review', 'submit', 'primary');
    action('Run SDK checks', 'run', status === 'Ready' ? '' : 'primary');
    actions.push(`<button data-edit="${id}">Edit</button>`);
    action('Archive', 'archive');
  }
  return `<article class="card app-card"><div class="row between"><h2>${safe(name)}</h2>${tag(status, status === 'Sandbox approved' || status === 'Ready' ? 'ok' : ['Failed', 'Changes requested', 'Revoked'].includes(status) ? 'bad' : '')}</div>
  <p>${clients[language]} · ${productsBySlug[product]} · ${app.days} days · v${version}</p>
  ${app.evidence ? '<p>9/9 checks passed · teardown verified</p>' : ''}
  ${app.code ? `<div class="handoff"><label>Single-use review code<input readonly value="${safe(app.code)}"></label><p>Give this code to a reviewer in another browser context. Use Refresh list after their decision.</p></div>` : ''}
  ${status === 'Sandbox approved' ? '<p>Approved for sandbox use only. Production access is blocked.</p>' : ''}
  <div class="actions">${actions.join('')}</div>
  <details><summary>Readiness history (${history.length})</summary>${history.map((h) => `<div class="line"><span class="muted">${time(h.time)} · v${h.version} · ${clients[h.language]} · ${productsBySlug[h.product]} · ${h.days} days</span><b>${safe(h.event)}</b></div>`).join('')}</details></article>`;
}
function applications() {
  if (session)
    return `<div class="card"><h2>Workspace active</h2><p>End this session before managing applications. Application runs need a fresh sandbox.</p></div>`;
  const apps = portfolio?.apps ?? [];
  const edit = apps.find((a) => a.id === editing);
  return (
    `<div class="card app-info"><div class="row between"><h2>Private sandbox</h2>${tag('Production blocked')}</div><p>${portfolio ? 'Temporary records expire at ' + time(portfolio.expires) + '.' : 'Register up to five apps for 30 minutes.'} Run all nine checks, end the session, then submit for a simulated review. No decision enables production.</p><a class="inline guided-link" href="#registry">Try a separate PostgreSQL registry ${icon('arrow', 16)}</a></div>` +
    (edit || apps.length < 5 ? section('Configuration', appForm(edit)) : '') +
    (apps.length
      ? section('My applications', apps.map(appCard).join(''), btn('Refresh list', 'state'))
      : '') +
    section(
      'Review another application',
      `<div class="card"><p>Local rehearsal only. Use a separate browser context from the applicant. This does not verify reviewer identity.</p>
  ${review ? `<h3>${safe(review.name)} · v${review.version}</h3><p>${clients[review.language]} · ${productsBySlug[review.product]} · ${review.days} days · ${time(review.evidence.time)}</p><p>9/9 checks passed · teardown verified</p><div class="actions"><button class="primary" id="approve">Approve sandbox</button><button id="changes">Request changes</button><button id="cancelReview">Cancel</button></div>` : `<form class="controls" id="review"><label>Review code<input required id="code" autocomplete="off" pattern="[a-f0-9]{32}" maxlength="32"></label><button>Inspect submission</button></form>`}</div>`,
    )
  );
}
function registryView() {
  if (!session)
    return (
      `<div class="hero"><div class="eyebrow inline">${icon('registry', 16)}PostgreSQL rehearsal</div><h2>Register a test application</h2><p>Work through seller consent, HTTPS checks and review in separate browser contexts. One application and one SDK run per five-minute database.</p>
  <form class="controls" id="startRegistry"><label>Test slug<input id="registrySlug" required pattern="[a-z][a-z0-9\\-]{2,23}" maxlength="24" title="3–24 lowercase letters, numbers or hyphens" placeholder="sample-client"></label>${select(
    'holder',
    'Holder',
    [
      ['personal', 'Personal'],
      ['organization', 'Organization'],
    ],
  )}${select('runtime', 'Source SDK', Object.entries(clients))}<button class="primary">Create registry</button></form></div>` +
      section(
        'Join a registry',
        `<div class="card"><h3>Seller, reviewer or operator</h3><p>Open this page in a separate browser profile or private window. Use a one-time invitation from the developer. Roles are simulated, not verified identities.</p><form id="joinRegistry" class="controls"><label>Invitation code<input id="invite" autocomplete="off" required pattern="[a-f0-9]{32}" maxlength="32"></label><button>Join registry</button></form></div>`,
      ) +
      section(
        'Scope',
        `<div class="card"><p>Use synthetic names only. This lab starts a new test product with ten days of use. Refresh reads the database. Ending the session or reaching its deadline deletes the cluster. No real permissions or production access.</p></div>`,
      )
    );
  if (!session.ledger)
    return '<div class="card"><p>End your current workspace before opening the registry.</p></div>';
  const { role, ledger: l, invitations } = session;
  const actions = [];
  const add = (title, verb, style = 'primary') => actions.push(btn(title, 'ledger ' + verb, style));
  const waiting = {
    DRAFT: 'The seller must consent to this version.',
    CONSENTED: 'The developer can now run the nine SDK checks.',
    READY: 'The developer can submit or simulate an interrupted submission.',
    SUBMITTED: 'The reviewer can approve or return this submission.',
    APPROVED: 'Sandbox review complete. Production remains blocked.',
    SUSPENDED: 'Suspended. The operator can reopen to a new draft or revoke.',
    REVOKED: 'Revoked. No further changes are possible.',
  };
  let hint = waiting[l.state];
  if (l.attempted && !l.checks && ['DRAFT', 'CONSENTED'].includes(l.state))
    hint = 'This run cannot be reused. Start a new registry for another SDK test.';
  if (role === 'seller' && l.state === 'DRAFT' && !l.attempted) add('Consent to product', 'consent');
  if (role === 'developer') {
    if (l.state === 'CONSENTED' && !l.attempted) add('Run HTTPS checks', 'test');
    if (l.state === 'READY') {
      add('Submit for review', 'submit');
      add('Simulate interruption', 'interrupt', '');
    }
    if (l.state === 'SUBMITTED') add('Withdraw submission', 'withdraw', '');
  }
  if (role === 'reviewer' && l.state === 'SUBMITTED') {
    add('Approve sandbox', 'approve');
    add('Request changes', 'return', '');
  }
  if (role === 'operator' && l.state !== 'REVOKED') {
    if (l.state === 'SUSPENDED') add('Reopen as draft', 'reopen');
    else add('Suspend', 'suspend', '');
    add('Revoke', 'revoke', 'danger');
  }
  const invites = invitations
    ? section(
        'Role invitations',
        `<div class="card"><p>Share each code privately with one separate browser context. Ask participants to open <code>#registry</code> on this dashboard. Refresh after another role acts.</p><a class="inline guided-link" href="/#registry" target="_blank" rel="noopener noreferrer">Open participant tab ${icon('arrow', 16)}</a><div class="grid invite-grid">${['seller', 'reviewer', 'operator'].map((name) => (invitations[name] ? `<label>${pretty(name)} code<input readonly value="${safe(invitations[name])}"></label>` : `<b>${pretty(name)} · joined</b>`)).join('')}</div></div>`,
      )
    : '';
  return (
    `<div class="card app-card"><div class="row between"><span class="eyebrow">${pretty(role)} · ${pretty(l.holder)}</span>${tag(pretty(l.state), l.effective ? 'ok' : '')}</div><h2>${safe(l.slug)}</h2><p>${clients[l.language]} · v${l.version} · ${l.checks}/9 current checks · ${l.effective ? 'Sandbox approved' : 'No effective approval'}</p><p>${hint}</p><div class="actions">${actions.join('')}${btn('Refresh registry', 'state')}<button id="auditReport">Download governance report</button></div></div>` +
    invites +
    section(
      'Committed history',
      `<div class="card table">${l.history
        .slice()
        .reverse()
        .map(
          (h) =>
            `<div class="line"><span class="muted">#${h.sequence} · v${h.version}</span><b>${pretty(h.action)}</b>${tag(pretty(h.state))}<span class="spacer"></span><span class="muted">${pretty(h.role)} · ${time(h.at)}</span></div>`,
        )
        .join('')}</div>`,
      tag('Reconciled', 'ok'),
    ) +
    `<p class="app-run">Last verified snapshot. Refresh before exporting. Ending this session erases the database for every participant.</p>`
  );
}
function exportAudit() {
  const { language, holder, version, sequence, state, checks, reconciled, effective, history } =
    session.ledger;
  saveJson('registry-governance.json', {
    profile: 'registry-lab-v1',
    source: 'LOCAL_HTTPS',
    checkpointResults: Object.keys(checkpoints).map((id) => ({
      id,
      status: checks === 9 ? 'Passed' : 'No current pass',
    })),
    environment: 'SANDBOX',
    productionAuthorized: false,
    language,
    holder,
    version,
    sequence,
    state,
    checks,
    reconciled,
    effective,
    history,
  });
}

const recoveryExports = [
  {
    gate: 'cold',
    id: 'coldEvidence',
    label: 'cold-start recovery',
    file: 'enterprise-cold.json',
    scope: 'cold-start recovery',
  },
  {
    gate: 'anchor',
    id: 'anchorEvidence',
    label: 'coordinated rollback',
    file: 'enterprise-anchor.json',
    scope: 'coordinated rollback protection',
  },
  {
    gate: 'dual',
    id: 'dualEvidence',
    label: 'dual recovery',
    file: 'enterprise-dual.json',
    scope: 'durable witness recovery',
  },
  {
    gate: 'rollback',
    id: 'rollbackEvidence',
    label: 'journal rollback',
    file: 'enterprise-rollback.json',
    scope: 'journal rollback protection',
  },
  {
    gate: 'coordinator',
    id: 'coordinatorEvidence',
    label: 'coordinator recovery',
    file: 'enterprise-coordinator.json',
    scope: 'coordinator recovery',
  },
  {
    gate: 'race',
    id: 'raceEvidence',
    label: 'concurrency',
    file: 'enterprise-race.json',
    scope: 'concurrent recovery',
  },
  {
    gate: 'crash',
    id: 'crashEvidence',
    label: 'crash recovery',
    file: 'enterprise-crash.json',
    scope: 'checkpoint crash recovery',
  },
  {
    gate: 'custody',
    id: 'custodyEvidence',
    label: 'custody',
    file: 'enterprise-custody.json',
    scope: 'key-service restart and audit',
  },
  {
    gate: 'restart',
    id: 'restartEvidence',
    label: 'restart',
    file: 'enterprise-restart.json',
    scope: 'worker restart and custody audit',
  },
  {
    gate: 'encrypted',
    id: 'encryptedEvidence',
    label: 'encryption',
    file: 'enterprise-encrypted.json',
    scope: 'encrypted recovery drill',
  },
  {
    gate: 'enterprise',
    id: 'enterpriseEvidence',
    label: 'restore',
    file: 'enterprise-restore.json',
    scope: 'cold restore',
  },
  {
    gate: 'pitr',
    id: 'pitrEvidence',
    label: 'replay',
    file: 'enterprise-pitr.json',
    scope: 'named WAL target',
  },
  {
    gate: 'integrity',
    id: 'integrityEvidence',
    label: 'integrity',
    file: 'enterprise-integrity.json',
    scope: 'backup integrity drill',
  },
];
let releaseData,
  loadingReview = false,
  reviewFilter = 'all';
async function refreshReview() {
  if (loadingReview) return;
  loadingReview = true;
  releaseData = null;
  if (page === 'readiness') render();
  try {
    const response = await fetch('/release-review', { credentials: 'omit', cache: 'no-store' });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (
      data.review?.profile !== 'licensing-release-review-v1' ||
      data.review.productionAuthorized !== false ||
      data.review.decision !== 'BLOCKED'
    )
      throw Error();
    releaseData = data;
  } catch {
    releaseData = null;
  } finally {
    loadingReview = false;
    if (page === 'readiness') render();
  }
}
function releaseView() {
  if (loadingReview)
    return empty('activity', 'Checking the latest evidence…', 'No drills are started by the dashboard.');
  if (!releaseData)
    return `<div class="card"><h2>Assessment unavailable</h2><p>Production remains blocked. Check the local dashboard and try again.</p><div class="actions"><button id="refreshReview">Refresh assessment</button></div></div>`;
  const r = releaseData.review;
  const date = (value) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const filters = [
    ['all', 'All checks', r.checks.length],
    ['pass', 'Passed', r.counts.pass],
    ['fail', 'Failed', r.counts.fail],
    ['pending', 'Pending', r.counts.pending],
  ];
  const tabs = filters
    .map(
      ([id, label, count]) =>
        `<button data-filter="${id}" aria-pressed="${reviewFilter === id}"><b>${count}</b>${label}</button>`,
    )
    .join('');
  const current = r.checks.filter((c) => reviewFilter === 'all' || reviewFilter === c.status);
  const groups = [
    ['Release controls', current.filter((c) => c.group === 'control')],
    ['Local evidence', current.filter((c) => c.group === 'local')],
  ];
  const row = (c) => {
    const deltas = c.differences?.length
      ? `<div class="surface">${c.differences.map((d) => `<div><small>${safe(d.name)}</small><b>${d.measured}</b> / ${d.allowed}</div>`).join('')}</div><small>Measured / approved</small>`
      : '';
    const proof = r.evidence[c.id];
    const item = recoveryExports.find((item) => item.gate === c.id);
    const download =
      item && proof
        ? `<div class="actions"><button id="${item.id}">Download ${item.label} evidence</button></div>`
        : '';
    const detail = proof ? `<details><summary>View evidence</summary>${raw(proof)}</details>${download}` : '';
    return `<div class="review-row"><div>${tag(pretty(c.status), c.status === 'pass' ? 'ok' : c.status === 'fail' ? 'bad' : 'waiting')}</div><div><h3>${safe(c.title)}</h3><p>${safe(c.detail)}</p>${deltas}${detail}</div><span class="muted">${safe(c.owner)}</span></div>`;
  };
  const checklist = (title, steps) =>
    `<details class="card"><summary>${title}</summary><ol>${steps.map((s) => `<li>${safe(s)}</li>`).join('')}</ol></details>`;
  return (
    `<div class="card release-card"><div class="row between"><div class="eyebrow inline">${icon('readiness')}Sandbox assessment</div>${tag('Production blocked', 'bad')}</div>
 <h2>${r.localPass ? 'All nineteen local checks passed' : 'Local evidence needs review'}</h2>
 <p>${safe(r.limits)}</p><p>${r.collectedAt ? 'Collection started ' + safe(date(r.collectedAt)) + ' · ' : ''}Assessed ${safe(date(r.assessedAt))}</p>
 <div class="actions"><button id="brief" class="primary">Download executive brief</button><button id="technical">Download technical JSON</button><button id="refreshReview">${icon('reset', 15)} Refresh assessment</button></div></div>
 <div class="review-tabs" role="group" aria-label="Filter checks">${tabs}</div>` +
    (current.length
      ? groups
          .map(([title, checks]) =>
            checks.length
              ? section(title, `<div class="card table review-table">${checks.map(row).join('')}</div>`)
              : '',
          )
          .join('')
      : empty('readiness', 'No matching checks', 'Choose another filter to see more.')) +
    section(
      'Release checklist',
      `<div class="review-guide">${checklist('Deployment prerequisites', r.rollout)}${checklist('Rollback checklist', r.rollback)}<details class="card"><summary>Collect fresh evidence</summary><p>From the backend directory, run the command below on a prepared test host, then refresh this assessment. Collection starts local SDK and database drills. The review exits nonzero while release is blocked.</p><pre>npm run -s license:release-review -- --collect</pre><p>Local evidence expires after 24 hours or a change to the tested sources. Refresh reads the latest results and checks the feature freeze; it does not start tests.</p></details></div>`,
    )
  );
}

function render() {
  page = Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  if (session?.ledger) page = 'registry';
  if (session?.guide && page !== 'activity') page = 'integration';
  $('nav').innerHTML = Object.entries(pages)
    .filter(([id]) => !session?.ledger || id === 'registry')
    .filter(([id]) => !session?.guide || ['integration', 'activity'].includes(id))
    .map(
      ([id, [title]]) =>
        `${id === 'overview' ? '<h3>Workspace</h3>' : id === 'playground' ? '<h3>Developer tools</h3>' : ''}<a href="#${id}" ${page === id ? 'class="active" aria-current="page"' : ''}>${icon(id, 19)}${id === 'overview' ? 'Overview' : title}</a>`,
    )
    .join('');
  const [title, subtitle] = pages[page],
    live = session?.plan || session?.guide || session?.ledger;
  const actions = session
    ? `<div class="actions"><span class="muted clock" id="timer"></span>${live && !session.application && !session.ledger ? btn(icon('reset', 15) + 'Reset', 'reset') : ''}${session.ledger && session.role !== 'developer' ? btn('Leave registry', 'ledger leave') : btn('End session', 'end')}</div>`
    : '';
  let content = '';
  if (page === 'overview')
    content =
      (live ? summary() : setup()) +
      toolCards() +
      section(
        'Recent activity',
        activity(3),
        '<a class="inline muted" href="#activity">View all ' + icon('arrow', 15) + '</a>',
      );
  else if (page === 'acceptance') content = '<div id="acceptanceDesk">Loading review tools…</div>';
  else if (page === 'readiness') content = releaseView();
  else if (page === 'registry') content = registryView();
  else if (page === 'applications') content = applications();
  else if (page === 'integration')
    content =
      (session?.application
        ? `<p class="app-run">${safe(session.application)} · ${productsBySlug[session.guide.product]} · ${session.guide.days} days · End session after all checks to record readiness.</p>`
        : '') + integration();
  else if (page === 'activity') content = activity();
  else if (!live) content = setup();
  else
    content = { products, licenses: summary, installations, webhooks, time: simulator, playground }[page]();
  $('view').innerHTML =
    `<div class="page row"><div><h1>${title}</h1><p>${subtitle}</p></div>${actions}</div>${session && (session.remaining < (session.ledger ? 1 : 2) || (!session.workspaces && !live)) ? '<p class="limit">Session limit reached. End this session to start a new one.</p>' : ''}${content}`;
  const desk = $('acceptanceDesk');
  if (desk)
    import('/acceptance.js')
      .then(({ mount }) => {
        if (desk.isConnected) mount(desk, { saveJson, saveText, tag, safe, icon });
      })
      .catch(() => {
        desk.textContent = 'Review tools unavailable. Production remains blocked.';
      });
  if ($('language') && !editing) {
    const choice = new URLSearchParams(location.search).get('sdk');
    if (Object.hasOwn(clients, choice)) $('language').value = choice;
  }
  if ($('runtime')) {
    const choice = new URLSearchParams(location.search).get('sdk');
    if (Object.hasOwn(clients, choice)) $('runtime').value = choice;
  }
  if ($('preset')) {
    const control = $('preset');
    control.onchange = () => {
      $('device').disabled = control.value === 'verify';
    };
    control.onchange();
  }
  tick();
  lock();
}
function lock() {
  for (const control of $('view').querySelectorAll('button:not(#acceptanceDesk button)'))
    control.disabled =
      busy ||
      !connected ||
      !!(
        session &&
        page !== 'readiness' &&
        !['report', 'auditReport'].includes(control.id) &&
        control.dataset.command !== 'ledger leave' &&
        control.dataset.command !== 'end' &&
        (session.remaining < (session.ledger ? 1 : 2) ||
          (!session.workspaces && !session.plan && !session.guide && !session.ledger))
      );
}
function tick() {
  if (!busy && portfolio && Date.now() >= portfolio.expires) {
    portfolio = null;
    editing = 0;
    render();
    notice('Temporary application records expired.');
    return;
  }
  if (!$('timer') || !session) return;
  const left = Math.max(0, Math.ceil((session.expires - Date.now()) / 1000));
  $('timer').textContent =
    `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${session.remaining} commands`;
  if (!left && !busy) {
    session = null;
    if (!portfolio) token = handle();
    else run('state');
    render();
    notice('Session expired. Create a new workspace to continue.');
  }
}
setInterval(tick, 1000);
const prompts = {
  'ledger test': [
    'Run nine HTTPS checks?',
    'Tests include two 30-day renewals for ₦10 in simulated funds. No real charge. Only one run is available in this database.',
    'Run checks',
  ],
  'ledger revoke': ['Revoke application?', 'Revocation is final for this registry.', 'Confirm revocation'],
  revoke: ['Revoke this test license?', 'Active installations will close. This cannot be undone.', 'Revoke'],
  reset: [
    'Reset workspace?',
    'This clears your test product, device handles and history. Session limits stay in place.',
    'Reset',
  ],
  end: ['End session?', 'Stop the console and discard its temporary workspace.', 'End session'],
};
function resultMessage(command, result) {
  if (command.startsWith('app register ')) return 'Application registered. Run SDK checks to begin.';
  if (command.startsWith('app submit ')) return 'Submitted. Share the review code privately.';
  if (command.startsWith('app approve ')) return 'Sandbox approval recorded.';
  if (command.startsWith('app changes ')) return 'Changes requested.';
  if (result?.guide?.failed) return 'Check failed. Review the diagnostic.';
  if (result?.guide)
    return result.guide.next
      ? 'Check passed. Next: ' + checkpoints[result.guide.next][0]
      : 'Local checks passed.';
  if (result?.error) return pretty(result.error);
  if (command.startsWith('hooks ') && !result?.deliveries?.length) return 'No queued events due.';
  if (command === 'end') return 'Session ended.';
  if (command === 'reset') return 'Workspace reset.';
  if (command.startsWith('new ')) return 'Workspace created. Test license issued.';
  return result?.status ? `License: ${pretty(result.status)}` : 'Command completed.';
}
async function run(command) {
  if (busy) return;
  const coverage =
    command === 'step renew'
      ? 'use'
      : command === 'step updates'
        ? 'update'
        : command.startsWith('renew ')
          ? command.slice(6)
          : null;
  const appPrompt = command.startsWith('app archive ')
    ? ['Archive application?', 'This application will become read-only.', 'Archive']
    : command.startsWith('app revoke ')
      ? ['Revoke approval?', 'Check this version again before resubmitting.', 'Revoke']
      : null;
  const prompt = coverage
    ? [
        'Extend coverage?',
        `Spend ₦5 in simulated funds for 30 additional days of ${coverage} coverage. No real charge.`,
        'Confirm renewal',
      ]
    : appPrompt || prompts[command];
  if (prompt && !(await dialog(...prompt))) return;
  busy = true;
  lock();
  if (command !== 'state')
    notice(
      /^(new|guide|app run|ledger new) /.test(command)
        ? 'Preparing the database and issuing your test license…'
        : 'Running sandbox command…',
      true,
    );
  try {
    const response = await fetch('/lab', {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-Lab-Session': token },
      body: JSON.stringify({
        command,
        revision: command.startsWith('app ') ? (portfolio?.revision ?? null) : (session?.revision ?? null),
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 410) {
        session = null;
        connected = true;
        if (!portfolio) token = handle();
      }
      if (data.error === 'REVIEW_UNAVAILABLE') review = null;
      throw Error(data.error);
    }
    connected = true;
    const linked = session?.application;
    portfolio = data.portfolio;
    if (portfolio) portfolio.expires = Date.now() + Math.max(0, portfolio.expires - data.now);
    review = data.review ? { ...data.review, code: command.split(' ')[2] } : null;
    editing = 0;
    session = data.workspace;
    if (session) session.expires = Date.now() + Math.max(0, session.expires - data.now);
    if (command === 'ledger leave' && !portfolio) token = handle();
    if (command === 'end' && !portfolio) token = handle();
    if (command === 'end' && linked) location.hash = 'applications';
    if (command.startsWith('app run ')) location.hash = 'integration';
    if (data.rolledBack) notice('Submission rolled back. History unchanged. You can retry.');
    else if (data.error)
      notice(
        data.error === 'CHECK_FAILED'
          ? 'Checks failed. Verify the worker and start a fresh registry.'
          : 'Operation unavailable. Refresh the registry.',
      );
    else if (command !== 'state') notice(resultMessage(command, session?.history[0]?.result));
  } catch (err) {
    const hints = {
      INVITE_UNAVAILABLE: 'Invalid, expired or already used invitation.',
      ROLE_REQUIRED: 'This role cannot perform that action.',
      REVIEW_UNAVAILABLE: 'Use a current review code from another browser context.',
      REGISTRY_LIMIT: 'Registration limit reached. Wait for the temporary records to expire.',
      EXPIRING: 'Less than six minutes remain. Wait for these records to expire before starting another run.',
      INVALID_TRANSITION: 'This action is not available. Refresh the application list.',
      UNCHANGED: 'Change the configuration before saving.',
      DUPLICATE: 'Choose a different application slug.',
      END_FIRST: 'End the current workspace before managing applications.',
      CLEANUP_FAILED: 'Cleanup could not be verified. Stop the local dashboard and discard the test host.',
      BUSY: 'A command is running. Reload shortly.',
      CAPACITY: 'Both local sessions are in use. Try again shortly.',
      STALE: 'This view has changed. Reload before continuing.',
      ENDED: 'Session ended. Wait a moment before creating a new workspace.',
      WORKER_STOPPED: 'The sandbox stopped. Reload to check the session.',
      INVALID_COMMAND: 'Check your input and try again.',
    };
    notice(hints[err.message] || 'Unable to confirm this operation. Reload to check the session.');
  } finally {
    busy = false;
    render();
  }
}
$('view').onclick = (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.edit || el.id === 'cancelEdit') {
    editing = Number(el.dataset.edit) || 0;
    render();
    $('slug')?.focus();
  }
  if (el.id === 'cancelReview') {
    review = null;
    render();
  }
  if (el.id === 'approve' || el.id === 'changes') run(`app ${el.id} ${review.code}`);
  if (el.id === 'refreshReview') return refreshReview();
  if (el.dataset.filter) {
    reviewFilter = el.dataset.filter;
    render();
    $('view').querySelector('[aria-pressed=true]')?.focus();
    return;
  }
  if (el.id === 'brief') return saveText('licensing-executive.md', releaseData.brief, 'text/markdown');
  const recoveryExport = recoveryExports.find((item) => item.id === el.id);
  if (recoveryExport && releaseData?.review.evidence[recoveryExport.gate]) {
    const { assessedAt, collectedAt, sourceFingerprint, evidence } = releaseData.review;
    return saveJson(recoveryExport.file, {
      ...evidence[recoveryExport.gate],
      assessedAt,
      collectedAt,
      sourceFingerprint,
      decision: 'BLOCKED',
      scope: `Disposable PostgreSQL · same-host ${recoveryExport.scope}`,
    });
  }
  if (el.id === 'technical') return saveJson('licensing-technical.json', releaseData.review);
  if (el.id === 'auditReport') exportAudit();
  if (el.id === 'report') downloadReport();
  if (el.dataset.command) run(el.dataset.command);
  if (el.dataset.detail)
    dialog('Operation details', JSON.stringify(session.history[+el.dataset.detail], null, 2));
};
$('view').onsubmit = (e) => {
  e.preventDefault();
  switch (e.target.id) {
    case 'startRegistry':
      return run(`ledger new ${$('registrySlug').value} ${$('holder').value} ${$('runtime').value}`);
    case 'joinRegistry':
      return run('ledger join ' + $('invite').value);
    case 'application':
      return run(
        `app ${editing ? 'configure ' + editing : 'register'} ${$('slug').value} ${$('language').value} ${$('product').value} ${$('duration').value}`,
      );
    case 'review':
      return run('app inspect ' + $('code').value);
    case 'guided':
      return run('guide ' + $('runtime').value);
    case 'setup':
      return run(`new ${$('slots').value} ${$('days').value}`);
    case 'advance':
      return run(`advance ${$('jump').value}`);
    case 'api':
      return run($('preset').value + ($('preset').value === 'verify' ? '' : ' ' + $('device').value));
  }
};
onhashchange = () => {
  editing = 0;
  review = null;
  menu(false);
  render();
  if (page === 'readiness') refreshReview();
  $('main').focus();
  scrollTo(0, 0);
};
render();
if (page === 'readiness') refreshReview();
run('state');
