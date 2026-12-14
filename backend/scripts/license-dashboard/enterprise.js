import { checks, evaluate, faults, simulate } from '../license-enterprise.ts';

// Keep simulated results separate from pinned staging and SDK observations.
export function enterprise(root, { saveJson, tag }, update) {
  const find = (id) => root.querySelector('#' + id);
  root.innerHTML = `<div class="row between"><h2>Enterprise recovery</h2>${tag('Synthetic only', 'waiting')}</div>
 <p>Replay a backup and its final changes twice. Compare six controls across separate test cohorts. No live orders, memberships or payments are changed.</p>
 <div class="controls"><label>Recovery scenario<select id="enterpriseFault">${Object.entries(faults)
   .map(([key, label]) => `<option value="${key}">${label}</option>`)
   .join('')}</select></label>
 <button class="primary" id="enterpriseRun">Run rehearsal</button><button id="enterpriseSample" disabled>Download fixture</button></div>
 <details class="review-guide"><summary>Check a saved fixture</summary><p>Select a synthetic enterprise-rehearsal-v1 JSON file, up to 32 KiB. Never select customer records.</p><label>Enterprise fixture<input type="file" id="enterpriseFile" accept=".json"></label><button id="enterpriseClear">Clear fixture</button></details>
 <div role="status" id="enterpriseResult"></div>`;
  const result = find('enterpriseResult'),
    file = find('enterpriseFile'),
    choice = find('enterpriseFault'),
    sample = find('enterpriseSample');
  let version = 0,
    fixture = null;
  function clear() {
    version++;
    fixture = null;
    sample.disabled = true;
    result.replaceChildren();
    update(null);
  }
  function show(input, scenario) {
    const report = evaluate(input);
    update({ ...report, scenario, checkedAt: new Date().toISOString() });
    if (report.failures.includes('invalid_evidence')) {
      result.innerHTML =
        '<p class="finding">Invalid enterprise fixture. Check the size, profile and expected fields.</p>';
      return;
    }
    const count = Object.keys(checks).length;
    result.innerHTML = `<div class="row between"><h3>${count - report.failures.length} of ${count} controls match</h3>${report.matched ? tag('Rehearsal matched', 'green') : tag('Recovery blocked', 'bad')}</div>
   <div class="enterprise-checks">${Object.entries(checks)
     .map(([key, [title, expectation]]) => {
       const failed = report.failures.includes(key);
       return `<div><div class="row between"><b>${title}</b>${failed ? tag('Mismatch', 'bad') : tag('Match', 'green')}</div><small>Expected: ${expectation}</small></div>`;
     })
     .join('')}</div><p>Simulation only. Not staging evidence or approval to resume.</p>`;
  }
  choice.onchange = find('enterpriseClear').onclick = () => {
    file.value = '';
    clear();
  };
  find('enterpriseRun').onclick = () => {
    file.value = '';
    clear();
    fixture = simulate(choice.value);
    show(fixture, choice.value);
    sample.disabled = false;
  };
  sample.onclick = () => {
    if (fixture) saveJson('enterprise-rehearsal.json', fixture);
  };
  file.onchange = async () => {
    clear();
    const revision = version,
      selected = file.files[0];
    if (!selected) return;
    let parsed;
    try {
      if (selected.size <= 32768) parsed = JSON.parse(await selected.text());
    } catch {
      /* Fixed message below. */
    }
    if (version === revision && root.isConnected) show(parsed, 'imported');
  };
}
