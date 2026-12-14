import { enterprise } from './enterprise.js';
import { inspect, finish } from '../license-inspection.ts';
import { verifyBundle } from '../../../frontend/src/app/developer/licensing/v1/packages.ts';

const groups = {
  scope: 'Scope',
  dependencies: 'Imports',
  builds: 'Build inputs',
  backend: 'Backend',
  clients: 'Interfaces',
  sdk: 'SDKs',
  checks: 'Review tools',
};
const reasons = {
  file_set: 'Select the required JSON files once each, with no extras. Limit: 1 MiB per file.',
  evidence_pin: 'Bundle checksum does not match the independent pin.',
  target: 'Check the staging domain, release SHA and channel.',
  rollback_mismatch: 'Rollback records disagree. See the findings below.',
  'licensing-rollback':
    'Missing or invalid rollback data. Check holder counts, prior access, fencing and payment effects.',
  'licensing-run': 'Missing or invalid run summary. Check lifecycle assertions and workload data.',
  checkpoint_order: 'Check the pause and restore times against the run window.',
  cohort: 'Unit sets differ or contain duplicates.',
  coverage: 'Include a paid unit and a fully reversed unit.',
  reversal: 'The reversal is not consistent with the charge.',
  settlement: 'Payer, currency or payment effects differ.',
  ownership: 'Current holder or ownership epoch differs.',
  access: 'Use rights disagree with the reversal.',
  run_binding: 'Rollback is bound to a different run.',
  sample_size: 'The cohort exceeds the tenant snapshot.',
  sdk_bundle: 'Check the eight extracted files, their checksums, candidate version and manifest pin.',
  unreadable: 'Could not read files. Use a secure browser and select the files again.',
};
async function sha(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}
async function staging(files, form) {
  const env = {
    SOURCE_SHA: form.commit.value.trim(),
    STAGING_DOMAIN: form.domain.value.trim(),
    LICENSE_CHANNEL: form.channel.value,
    LICENSE_EVIDENCE_SHA256: form.pin.value.trim(),
  };
  const names = [
    'config',
    'schema',
    'health',
    'licensing-run',
    'licensing-rollback',
    'staging-deployment-evidence',
    'storage',
    'email',
  ];
  if (!['WALLET', 'CHANGE'].includes(env.LICENSE_CHANNEL)) names.push(env.LICENSE_CHANNEL.toLowerCase());
  const selected = new Map(files.map((file) => [file.name, file]));
  if (
    files.length !== names.length ||
    files.some((f) => !f.size || f.size > 1048576) ||
    names.some((n) => !selected.has(n + '.json'))
  )
    return { status: 'Blocked', blockers: ['file_set'] };
  const data = new Map();
  for (const name of names) {
    const bytes = await selected.get(name + '.json').arrayBuffer();
    data.set(name, {
      text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes),
      hash: await sha(bytes),
    });
  }
  const review = inspect((name) => data.get(name), env, Date.now());
  const { blockers, reconciliation } = finish(
    review,
    await sha(new TextEncoder().encode(review.manifest)),
    env,
  );
  return { status: blockers.length ? 'Blocked' : 'Ready for human review', blockers, reconciliation };
}
async function sdk(files, form) {
  const { rehearsal } = await verifyBundle(files, form.pin.value.trim());
  return {
    status: rehearsal ? 'Source rehearsal' : 'Native manifest',
    packages: rehearsal ? 4 : 5,
    nativeVerified: false,
    blockers: [],
  };
}
const boundary =
  'Local review only. Freeze, owner approvals, staging provenance and native package checks remain separate. No deployment or publication authorized.';
export function mount(root, { tag, icon, safe, saveJson, saveText }) {
  const find = (id) => root.querySelector('#' + id);
  const state = { drift: null, staging: null, sdk: null, enterprise: null };
  const field = (name, label, hint, max) =>
    `<label>${label}<input required name="${name}" autocomplete="off" spellcheck="false" maxlength="${max}" placeholder="${hint}"></label>`;
  function panel(id, title, description, inputs, pin) {
    return `<div class="card"><div class="row between"><h2>${title}</h2><span id="${id}Status"></span></div><p>${description}</p>
 <form id="${id}Form" autocomplete="off">${inputs}${field('pin', pin, '64 lowercase hex characters', 64)}
 <label>${id === 'sdk' ? 'SDK package files' : 'Staging JSON files'}<input name="artifacts" type="file" multiple required></label>
 <div class="actions"><button class="primary">${id === 'sdk' ? 'Verify SDK bundle' : 'Check evidence'}</button><button type="reset">Clear</button></div></form>
 <div role="status" id="${id}Result"></div></div>`;
  }
  root.innerHTML = `<div class="card drift-card"><div class="row between"><div><h2>Candidate drift</h2><p id="driftLabel" role="status"></p></div><button id="compare">${icon('reset', 15)} Compare again</button></div><div id="groups"></div><small>Compared with the local reference, not the approved freeze ceilings. <a href="#readiness">View release gates →</a></small></div>
 <section class="row between"><h2>Local file checks</h2><span class="inline muted">${icon('installations', 16)} Files stay in this tab</span></section>
 <div class="check-pair">${panel(
   'staging',
   'Staging evidence',
   'Select the deployment, storage, email, config, schema, health, run and rollback JSON files. Add the selected gateway report if applicable.',
   `<div class="target-pair">${field('domain', 'Staging domain', 'staging.example.test', 253)}<label>Channel<select name="channel">${['WALLET', 'CHANGE', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE'].map((v) => `<option>${v}</option>`).join('')}</select></label></div>${field('commit', 'Release commit', '40 lowercase hex characters', 40)}`,
   'Evidence SHA-256',
 )}
 ${panel('sdk', 'SDK integrity', 'Select the manifest, five packages, POM and changelog. Use the independent manifest checksum, not the ZIP digest.', '', 'Manifest SHA-256')}</div>
 <div class="card" id="enterprise"></div>
 <div class="card report-bar"><div class="row between"><h2>Reviewer report</h2>${tag('Production blocked', 'bad')}</div><p>${boundary}</p><div class="actions"><button id="deskJson">Download reviewer JSON</button><button id="deskBrief">Download reviewer brief</button></div></div>`;
  enterprise(find('enterprise'), { saveJson, tag }, (value) => {
    state.enterprise = value;
  });
  const pending = new Set();
  function busy(key, value) {
    if (value) pending.add(key);
    else pending.delete(key);
    find('deskJson').disabled = find('deskBrief').disabled = !!pending.size;
  }
  async function refresh() {
    busy('drift', true);
    find('compare').disabled = true;
    state.drift = null;
    find('driftLabel').textContent = 'Comparing seven groups…';
    find('groups').replaceChildren();
    try {
      const res = await fetch('/acceptance-drift', { cache: 'no-store' });
      if (!res.ok) throw Error();
      const d = await res.json();
      if (
        d.profile !== 'licensing-drift-v1' ||
        d.productionAuthorized !== false ||
        d.groups.join() !== Object.keys(groups).join()
      )
        throw Error();
      state.drift = d;
      find('driftLabel').textContent =
        (d.matched
          ? 'All seven groups match'
          : `Review differences: ${[...d.changed, ...d.outsideAttribution].join(', ')}`) +
        ' · ' +
        new Date(d.checkedAt).toLocaleTimeString();
      find('groups').innerHTML = d.groups
        .map(
          (key) =>
            `<div class="${d.changed.includes(key) ? 'bad' : 'green'}">${d.changed.includes(key) ? 'Changed' : 'Match'}<b>${groups[key]}</b></div>`,
        )
        .join('');
    } catch {
      find('driftLabel').textContent = 'Comparison unavailable. Check the scope inventory and reference.';
    } finally {
      busy('drift', false);
      find('compare').disabled = false;
    }
  }
  find('compare').onclick = refresh;
  refresh();
  for (const [id, check] of Object.entries({ staging, sdk })) {
    const form = find(id + 'Form'),
      status = find(id + 'Status'),
      result = find(id + 'Result');
    let revision = 0;
    function reset() {
      revision++;
      state[id] = null;
      status.innerHTML = tag('Not checked');
      result.replaceChildren();
      busy(id, false);
      form.querySelector('button').disabled = false;
    }
    form.onreset = form.oninput = form.onchange = reset;
    reset();
    form.onsubmit = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      reset();
      const current = revision;
      busy(id, true);
      form.querySelector('button').disabled = true;
      status.innerHTML = tag('Checking…');
      const report = await check(Array.from(form.artifacts.files), form).catch(() => ({
        status: 'Blocked',
        blockers: [id === 'sdk' ? 'sdk_bundle' : 'unreadable'],
      }));
      if (current !== revision || !root.isConnected) return;
      state[id] = { ...report, checkedAt: new Date().toISOString() };
      busy(id, false);
      form.querySelector('button').disabled = false;
      status.innerHTML = tag(
        report.status,
        report.blockers.length ? 'bad' : id === 'sdk' ? 'waiting' : 'green',
      );
      const r = report.reconciliation;
      const codes = [...report.blockers, ...(r?.issues || [])];
      result.innerHTML =
        (r
          ? `<p><b>${r.units} units</b> · ${r.issues.length ? 'Reconciliation differs' : 'Finance and ownership records agree'}. ${report.blockers.length ? 'Evidence still blocked.' : ''}</p>`
          : '') +
        (id === 'sdk'
          ? `<p>${report.packages ? `${report.packages}/5 installed checks listed. ${report.packages === 4 ? 'Source ZIP is not NuGet.' : 'Run the native CLI and installed consumer suite.'}` : 'No verified package set.'} Native readiness not established.</p>`
          : '') +
        codes
          .map(
            (code) =>
              `<p class="finding">${safe(reasons[code] || 'Check ' + code.replaceAll('_', ' ') + '.')}</p>`,
          )
          .join('');
    };
  }
  function report() {
    return {
      profile: 'licensing-acceptance-v1',
      environment: 'SANDBOX',
      decision: 'BLOCKED',
      productionAuthorized: false,
      publicationAuthorized: false,
      generatedAt: new Date().toISOString(),
      ...state,
      boundary,
    };
  }
  find('deskJson').onclick = () => saveJson('licensing-acceptance.json', report());
  find('deskBrief').onclick = () => {
    const r = report();
    const lines = [
      '# Licensing acceptance · BLOCKED',
      r.generatedAt,
      boundary,
      '## Candidate drift',
      r.drift
        ? r.drift.matched
          ? 'All seven groups match.'
          : 'Review: ' + [...r.drift.changed, ...r.drift.outsideAttribution].join(', ')
        : 'Unavailable',
    ];
    for (const [title, value] of [
      ['Staging evidence', r.staging],
      ['SDK integrity', r.sdk],
    ]) {
      lines.push('## ' + title, value ? `${value.status} · ${value.checkedAt}` : 'Not checked');
      if (value?.reconciliation)
        lines.push(
          `${value.reconciliation.units} units · ${value.reconciliation.issues.length ? 'Discrepancies' : 'Records agree'}`,
        );
      if (value?.packages)
        lines.push(`${value.packages}/5 installed checks listed. Native readiness not established.`);
      for (const code of [...(value?.blockers || []), ...(value?.reconciliation?.issues || [])])
        lines.push(reasons[code] || code);
    }
    lines.push('## Enterprise recovery · synthetic only');
    if (r.enterprise) {
      const { scenario, matched, checkedAt, failures } = r.enterprise;
      lines.push(
        `${scenario} · ${checkedAt} · ${matched ? 'Rehearsal matched' : 'Blocked: ' + failures.join(', ')}`,
      );
    } else lines.push('Not checked');
    saveText('licensing-acceptance.md', lines.join('\n\n') + '\n', 'text/markdown');
  };
}
