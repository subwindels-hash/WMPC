import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

test('the local adapter rejects non-console requests without opening a workspace', async ({
  request,
  baseURL,
}) => {
  const headers = { 'X-Lab-Session': randomUUID(), Origin: baseURL! };
  const call = (command: string, origin = baseURL!) =>
    request.post('/lab', { headers: { ...headers, Origin: origin }, data: { command, revision: null } });
  expect((await call('new 1 1', 'https://example.invalid')).status()).toBe(403);
  for (const command of [
    'ledger new invalid personal bash',
    'ledger new invalid organization typescript\nverify',
    'app promote 1',
    'app register demo php studio 31',
    'app run 1\nverify',
    'guide bash',
    'step verify',
    'guide java extra',
    'new 6 1',
    'new 1 999',
    'new 1 1\nverify',
    'verify\n',
    'help',
    'x'.repeat(500),
  ])
    expect((await call(command)).status()).toBe(400);
  expect((await call('verify')).status()).toBe(410);
  expect(await (await call('state')).json()).toMatchObject({
    environment: 'SANDBOX',
    productionAuthorized: false,
    workspace: null,
  });
});

test('local dashboard drives a migrated console and keeps its workspace private', async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const link = async (name: string) => page.locator('nav').getByRole('link', { name, exact: true }).click();
  const operation = async (name: string) => {
    const response = page.waitForResponse((r) => r.url().endsWith('/lab'), { timeout: 50000 });
    await button(name).first().click();
    const r = await response;
    expect(r.status()).toBe(200);
    const body = await r.json();
    expect(body.productionAuthorized).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(
      /WIND-|@example|Bearer |key_envelope|challenge|publicKey|signature-input/i,
    );
    return body.workspace;
  };
  await page.goto('/');
  await expect(button('Create workspace')).toBeEnabled();
  await page.getByLabel('License days').fill('10');
  const opened = await operation('Create workspace');
  expect(opened.snapshot.decision).toMatchObject({
    use: { daysRemaining: 10 },
    activation: { used: 0, limit: 1 },
  });
  const other = await browser.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('button', { name: 'Create workspace' })).toBeEnabled();
  await other.getByLabel('Activation slots').selectOption('3');
  await other.getByRole('button', { name: 'Create workspace' }).click();
  await expect(other.getByText('0 of 3 slots used')).toBeVisible({ timeout: 50000 });
  const third = await other.request.post('/lab', {
    headers: { Origin: new URL(page.url()).origin, 'X-Lab-Session': randomUUID() },
    data: { command: 'new 1 5', revision: null },
  });
  expect(third.status()).toBe(429);
  await other.getByRole('button', { name: 'End session' }).click();
  const ended = other.waitForResponse((r) => r.url().endsWith('/lab'));
  await other.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  expect(await (await ended).json()).toMatchObject({ reset: true });
  await other.close();
  await link('Test products');
  await expect(page.getByText(/10 days of use/)).toBeVisible();
  await link('Installations');
  expect((await operation('Activate')).snapshot.devices).toEqual([1]);
  expect((await operation('Activate')).history[0].result.error).toBe('ACTIVATION_LIMIT');
  const stale = await page.evaluate(async (revision) => {
    const response = await fetch('/lab', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lab-Session': sessionStorage.getItem('windels.lab')!,
      },
      body: JSON.stringify({ command: 'renew use', revision }),
    });
    return response.status;
  }, opened.revision);
  expect(stale).toBe(409);
  await link('Webhook inspector');
  expect((await operation('Simulate failure')).events[0]).toMatchObject({
    topic: 'ACTIVATE',
    verified: true,
    status: 503,
  });
  expect((await operation('Retry queued')).events[0]).toMatchObject({
    topic: 'ACTIVATE',
    verified: true,
    status: 200,
  });
  await link('Time simulator');
  await page.getByLabel('Days to advance').fill('11');
  expect((await operation('Advance time')).snapshot.decision.status).toBe('EXPIRED');
  await link('Licenses');
  await button('Add 30 days · ₦5').first().click();
  const renewed = await operation('Confirm renewal');
  expect(renewed.snapshot).toMatchObject({
    testNGN: '45.00',
    decision: { status: 'ACTIVE', use: { daysRemaining: 30 } },
  });
  await link('API playground');
  await page.getByLabel('Operation').selectOption('check');
  expect((await operation('Run request')).history[0].result.activation.bindingValid).toBe(true);
  await page.reload();
  await expect(page.getByText(/bindingValid/)).toBeVisible();
  await link('Activity log');
  await button('Details').first().click();
  await expect(page.getByRole('dialog')).toContainText('check 1');
  await page.keyboard.press('Escape');
  await link('Installations');
  expect((await operation('Release')).snapshot.devices).toEqual([]);
  await link('Licenses');
  await button('Revoke license').click();
  expect((await operation('Revoke')).snapshot.decision.status).toBe('REVOKED');
  await page.setViewportSize({ width: 375, height: 800 });
  await button('Toggle navigation').focus();
  await page.keyboard.press('Enter');
  await link('Overview');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button('Reset').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset' }).click();
  await expect(button('Create workspace')).toBeEnabled();
  await expect(page.getByText('No activity yet')).toBeVisible();
  await button('End session').click();
  const cleanup = page.waitForResponse((r) => r.url().endsWith('/lab'));
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  expect(await (await cleanup).json()).toMatchObject({ reset: true, workspace: null });
  await expect(button('End session')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('guided SDK checks resume, enforce order, and export only observed results', async ({ page }) => {
  await page.goto('/?sdk=typescript#integration');
  const operation = async (name: string) => {
    await expect(page.getByRole('button', { name, exact: true }).last()).toBeEnabled();
    const pending = page.waitForResponse((r) => r.url().endsWith('/lab'), { timeout: 50000 });
    await page.getByRole('button', { name, exact: true }).last().click();
    const response = await pending;
    expect(response.status()).toBe(200);
    return (await response.json()).workspace;
  };
  const report = async () => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download report' }).click();
    const download = await pending;
    const { readFile } = await import('node:fs/promises');
    const text = await readFile(await download.path(), 'utf8');
    expect(text).not.toMatch(/WIND-|[a-f0-9]{32}|https?:|token|request|revision|session|signature|grant/i);
    return JSON.parse(text);
  };
  const start = await operation('Start guided run');
  expect(start.guide).toMatchObject({ language: 'typescript', passed: ['setup'], next: 'activate' });
  expect(await report()).toMatchObject({ localPass: false, productionAuthorized: false });
  for (const command of ['step download', 'activate 1']) {
    const state = await page.evaluate(
      async ({ command, revision }) =>
        (
          await (
            await fetch('/lab', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Lab-Session': sessionStorage.getItem('windels.lab')!,
              },
              body: JSON.stringify({ command, revision }),
            })
          ).json()
        ).workspace,
      { command, revision: start.revision },
    );
    expect(state.guide).toEqual(start.guide);
    expect(state.history[0].result.error).toBe(command === 'activate 1' ? 'GUIDED_ONLY' : 'STEP_UNAVAILABLE');
    start.revision = state.revision;
  }
  await page.reload();
  for (const step of [
    'activate',
    'expire',
    'renew',
    'coverage',
    'updates',
    'download',
    'release',
    'recover',
  ]) {
    const renew = ['renew', 'updates'].includes(step);
    if (renew) await page.getByRole('button', { name: 'Run check' }).click();
    const state = await operation(renew ? 'Confirm renewal' : 'Run check');
    expect(state.guide.passed.at(-1)).toBe(step);
  }
  await expect(page.getByRole('heading', { name: 'Local checks passed' })).toBeVisible();
  const result = await report();
  expect(result).toMatchObject({
    localPass: true,
    language: 'typescript',
    productionAuthorized: false,
    environment: 'SANDBOX',
    diagnostic: null,
  });
  expect(result.checks).toHaveLength(9);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  expect(await operation('Reset')).toMatchObject({ guide: null, history: [] });
  await expect(page.getByRole('button', { name: 'Download report' })).toHaveCount(0);
  await page.getByRole('button', { name: 'End session' }).click();
  expect(await operation('End session')).toBeNull();
});

test('application readiness follows the selected product, verified cleanup and separate sandbox review', async ({
  page,
  browser,
}) => {
  await page.goto('/#applications');
  const click = async (name: string) => page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Register' })).toBeEnabled();
  await page.getByLabel('Application slug').fill('demo-client');
  await page.getByLabel('Test product').selectOption('studio');
  await page.getByLabel('Trial length').selectOption('30');
  await click('Register');
  await expect(page.getByText('Draft')).toBeVisible();
  await expect(page.getByText('Submit for review')).toHaveCount(0);
  await click('Run SDK checks');
  await expect(page.getByText(/demo-client · Studio · theme · 30 days/)).toBeVisible({ timeout: 55000 });
  await expect(page.getByRole('button', { name: 'Reset' })).toHaveCount(0);
  for (let step = 1; step <= 8; step++) {
    await expect(page.getByText(`TypeScript · ${step} of 9 passed`)).toBeVisible();
    await click('Run check');
    if (step === 3 || step === 5) await click('Confirm renewal');
  }
  await expect(page.getByRole('heading', { name: 'Local checks passed' })).toBeVisible();
  await click('End session');
  await page.getByRole('dialog').getByRole('button', { name: 'End session' }).click();
  await expect(page.getByText('9/9 checks passed · teardown verified')).toBeVisible();
  await click('Submit for review');
  const handoff = page.getByLabel('Single-use review code');
  const code = await handoff.inputValue();
  await page.reload();
  await expect(handoff).toHaveValue(code);
  await page.getByLabel('Review code', { exact: true }).fill(code);
  await click('Inspect submission');
  await expect(page.getByRole('status')).toContainText('another browser context');
  const reviewer = await browser.newPage();
  await reviewer.goto('/#applications');
  await expect(reviewer.getByRole('button', { name: 'Inspect submission' })).toBeEnabled();
  await expect(reviewer.getByText('demo-client')).toHaveCount(0);
  await reviewer.getByLabel('Review code').fill(code);
  await reviewer.getByRole('button', { name: 'Inspect submission' }).click();
  await expect(reviewer.getByText('demo-client · v1')).toBeVisible();
  await reviewer.getByRole('button', { name: 'Approve sandbox' }).click();
  await expect(reviewer.getByRole('status')).toContainText('Sandbox approval recorded');
  await reviewer.close();
  await click('Refresh list');
  await expect(page.locator('article .badge')).toHaveText('Sandbox approved');
  await expect(page.getByText('Production blocked')).toBeVisible();
  await expect(handoff).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByText(/Readiness history/).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await click('Revoke approval');
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
  await click('Edit');
  await page.getByLabel('Source SDK').selectOption('python');
  await click('Save configuration');
  await expect(page.getByText('Python · Studio · theme · 30 days · v2')).toBeVisible();
  await expect(page.getByText('Submit for review')).toHaveCount(0);
});

test('database registry recovers a lost reply and reconciles independent role views', async ({
  page,
  browser,
}) => {
  type Tab = typeof page;
  page.setDefaultTimeout(9000);
  const click = async (tab: Tab, name: string) =>
    tab.getByRole('button', { name, exact: true }).last().click();
  const perform = async (tab: Tab, name: string) => {
    await expect(tab.getByRole('button', { name, exact: true }).last()).toBeEnabled();
    const pending = tab.waitForResponse((r) => r.url().endsWith('/lab'), { timeout: 55000 });
    await click(tab, name);
    const response = await pending;
    expect(response.status()).toBe(200);
    const result = await response.json();
    expect(result.productionAuthorized).toBe(false);
    return result.workspace;
  };
  await page.goto('/#registry');
  await expect(page.getByRole('button', { name: 'Create registry' })).toBeEnabled();
  await page.getByLabel('Test slug').fill('studio-alpha');
  await page.getByLabel('Holder').selectOption('organization');
  const opened = await perform(page, 'Create registry');
  expect(opened.ledger).toMatchObject({
    state: 'DRAFT',
    sequence: 1,
    holder: 'organization',
    reconciled: true,
  });
  const join = async (role: string) => {
    const tab = await browser.newPage();
    await tab.goto('/#registry');
    await expect(tab.getByRole('button', { name: 'Join registry' })).toBeEnabled();
    await tab.getByLabel('Invitation code').fill(opened.invitations[role]);
    const result = await perform(tab, 'Join registry');
    expect(result.role).toBe(role);
    expect(result.invitations).toBeUndefined();
    return tab;
  };
  const seller = await join('seller'),
    reviewer = await join('reviewer'),
    operator = await join('operator');
  const reject = async (tab: Tab, command: string, revision: string | null) =>
    tab.evaluate(
      async ({ command, revision }) =>
        (
          await fetch('/lab', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Lab-Session': sessionStorage.getItem('windels.lab')!,
            },
            body: JSON.stringify({ command, revision }),
          })
        ).status,
      { command, revision },
    );
  expect(await reject(page, 'ledger consent', opened.revision)).toBe(403);
  expect(await reject(reviewer, 'end', opened.revision)).toBe(403);
  expect((await perform(seller, 'Consent to product')).ledger.state).toBe('CONSENTED');
  expect(await reject(operator, 'ledger suspend', opened.revision)).toBe(409);
  await perform(page, 'Refresh registry');
  await click(page, 'Run HTTPS checks');
  expect((await perform(page, 'Run checks')).ledger).toMatchObject({
    state: 'READY',
    sequence: 3,
    checks: 9,
  });
  expect((await perform(page, 'Simulate interruption')).ledger.sequence).toBe(3);
  await expect(page.getByRole('status')).toContainText('rolled back');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Submit for review' })).toBeEnabled();
  // The server commits the submission, but this tab never receives the reply.
  await page.route(
    '**/lab',
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await click(page, 'Submit for review');
  await expect(page.getByRole('status')).toContainText('Unable to confirm');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Withdraw submission' })).toBeVisible();
  const submitted = await perform(reviewer, 'Refresh registry');
  expect(submitted.ledger).toMatchObject({ sequence: 4, state: 'SUBMITTED' });
  expect((await perform(reviewer, 'Approve sandbox')).ledger.effective).toBe(true);
  await perform(page, 'Refresh registry');
  const download = page.waitForEvent('download');
  await click(page, 'Download governance report');
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(await (await download).path(), 'utf8');
  expect(text).not.toMatch(
    /studio-alpha|[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}|invitation|token|request_digest|actor_id|@example/i,
  );
  const report = JSON.parse(text);
  expect(report).toMatchObject({
    state: 'APPROVED',
    effective: true,
    checks: 9,
    reconciled: true,
    productionAuthorized: false,
  });
  expect(report.checkpointResults).toHaveLength(9);
  expect(report.history.map((e: { action: string }) => e.action)).toEqual([
    'REGISTER',
    'CONSENT',
    'ATTEST',
    'SUBMIT',
    'APPROVE',
  ]);
  await perform(operator, 'Refresh registry');
  expect((await perform(operator, 'Suspend')).ledger.effective).toBe(false);
  expect((await perform(operator, 'Reopen as draft')).ledger).toMatchObject({
    state: 'DRAFT',
    version: 2,
    checks: 0,
  });
  await click(operator, 'Revoke');
  expect((await perform(operator, 'Confirm revocation')).ledger.state).toBe('REVOKED');
  await perform(page, 'Refresh registry');
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await click(page, 'End session');
  expect(await perform(page, 'End session')).toBeNull();
  await reviewer.reload();
  await expect(reviewer.getByRole('button', { name: 'Join registry' })).toBeEnabled();
  await Promise.all([seller.close(), reviewer.close(), operator.close()]);
});

test('personal registry accepts only one of two simultaneous role changes', async ({ request, baseURL }) => {
  const host = randomUUID(),
    seller = randomUUID(),
    operator = randomUUID();
  const send = (handle: string, command: string, revision: string | null = null) =>
    request.post('/lab', {
      headers: { Origin: baseURL!, 'X-Lab-Session': handle },
      data: { command, revision },
      timeout: 55000,
    });
  const initial = (await (await send(host, 'ledger new personal-demo personal typescript')).json()).workspace;
  expect(initial.ledger.sequence).toBe(1);
  expect((await send(seller, 'ledger join ' + initial.invitations.seller)).status()).toBe(200);
  expect((await send(randomUUID(), 'ledger join ' + initial.invitations.seller)).status()).toBe(409);
  expect((await send(operator, 'ledger join ' + initial.invitations.operator)).status()).toBe(200);
  const writes = await Promise.all([
    send(operator, 'ledger suspend', initial.revision),
    send(seller, 'ledger consent', initial.revision),
  ]);
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 409]);
  const current = (await (await send(host, 'state')).json()).workspace;
  expect(current.ledger).toMatchObject({ sequence: 2, reconciled: true, effective: false });
  expect(current.ledger.state).toBe(writes[0].ok() ? 'SUSPENDED' : 'CONSENTED');
  expect((await send(host, 'end', current.revision)).ok()).toBe(true);
  expect((await (await send(seller, 'state')).json()).workspace).toBeNull();
});

function reviewDownloads(page: Page) {
  return async (name: string) => {
    const { readFile } = await import('node:fs/promises');
    const waiting = page.waitForEvent('download', { timeout: 10000 });
    await page.getByRole('button', { name, exact: true }).click();
    return readFile(await (await waiting).path(), 'utf8');
  };
}

test('release review filters gates and exports the same blocked assessment without a session', async ({
  page,
}) => {
  const commands: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('/lab')) commands.push(req.postDataJSON().command);
  });
  const result = page.waitForResponse((r) => r.url().endsWith('/release-review'));
  await page.goto('/#readiness');
  const response = await result;
  expect(response.headers()['cache-control']).toBe('no-store');
  const { review, brief } = await response.json();
  expect(review).toMatchObject({ decision: 'BLOCKED', productionAuthorized: false, environment: 'SANDBOX' });
  expect(review.checks).toHaveLength(25);
  await expect(page.getByText('Production blocked', { exact: true })).toBeVisible();
  const rows = page.locator('.review-row');
  await expect(rows).toHaveCount(25);
  for (const status of ['pending', 'fail', 'pass']) {
    await page.locator(`[data-filter="${status}"]`).click();
    await expect(rows).toHaveCount(review.counts[status]);
  }
  await page.locator('[data-filter=all]').click();
  await page.getByText('Rollback checklist', { exact: true }).click();
  await expect(page.getByText(/Stop expansion and new enrollment/)).toBeVisible();
  const download = reviewDownloads(page);
  expect(JSON.parse(await download('Download technical JSON'))).toEqual(review);
  expect(await download('Download executive brief')).toBe(brief);
  if (review.evidence.crash) {
    const proof = JSON.parse(await download('Download crash recovery evidence'));
    expect(proof).toEqual({
      ...review.evidence.crash,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host checkpoint crash recovery',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#crashEvidence')).toHaveCount(0);
  if (review.evidence.custody) {
    const proof = JSON.parse(await download('Download custody evidence'));
    expect(proof).toEqual({
      ...review.evidence.custody,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host key-service restart and audit',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#custodyEvidence')).toHaveCount(0);
  if (review.evidence.restart) {
    const proof = JSON.parse(await download('Download restart evidence'));
    expect(proof).toEqual({
      ...review.evidence.restart,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host worker restart and custody audit',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#restartEvidence')).toHaveCount(0);
  if (review.evidence.encrypted) {
    const proof = JSON.parse(await download('Download encryption evidence'));
    expect(proof).toEqual({
      ...review.evidence.encrypted,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host encrypted recovery drill',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#encryptedEvidence')).toHaveCount(0);
  if (review.evidence.integrity) {
    const proof = JSON.parse(await download('Download integrity evidence'));
    expect(proof).toEqual({
      ...review.evidence.integrity,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host backup integrity drill',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#integrityEvidence')).toHaveCount(0);
  if (review.evidence.pitr) {
    const proof = JSON.parse(await download('Download replay evidence'));
    expect(proof).toEqual({
      ...review.evidence.pitr,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host named WAL target',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#pitrEvidence')).toHaveCount(0);
  if (review.evidence.enterprise) {
    const evidence = JSON.parse(await download('Download restore evidence'));
    expect(evidence).toMatchObject({
      ...review.evidence.enterprise,
      decision: 'BLOCKED',
      sourceFingerprint: review.sourceFingerprint,
    });
  } else await expect(page.locator('#enterpriseEvidence')).toHaveCount(0);
  expect(brief).toContain('BLOCKED');
  expect(brief).not.toMatch(/invitation|Bearer |@example|postgresql:|WIND-/);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator('.review-guide summary').last().click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const refresh = page.waitForResponse((r) => r.url().endsWith('/release-review'));
  await page.getByRole('button', { name: 'Refresh assessment' }).click();
  expect((await (await refresh).json()).review.productionAuthorized).toBe(false);
  expect(commands).toEqual(['state']);
});

// Keep independent export groups below Chromium's rapid download limit.
test('supervisor, coordinator, journal, witness, anchor and cold-start exports match the blocked review', async ({
  page,
}) => {
  const result = page.waitForResponse((r) => r.url().endsWith('/release-review'));
  await page.goto('/#readiness');
  const { review } = await (await result).json();
  expect(review).toMatchObject({ decision: 'BLOCKED', productionAuthorized: false });
  await expect(page.locator('.review-row')).toHaveCount(25);
  const download = reviewDownloads(page);
  if (review.evidence.cold) {
    const proof = JSON.parse(await download('Download cold-start recovery evidence'));
    expect(proof).toEqual({
      ...review.evidence.cold,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host cold-start recovery',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#coldEvidence')).toHaveCount(0);
  if (review.evidence.anchor) {
    const proof = JSON.parse(await download('Download coordinated rollback evidence'));
    expect(proof).toEqual({
      ...review.evidence.anchor,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host coordinated rollback protection',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#anchorEvidence')).toHaveCount(0);
  if (review.evidence.dual) {
    const proof = JSON.parse(await download('Download dual recovery evidence'));
    expect(proof).toEqual({
      ...review.evidence.dual,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host durable witness recovery',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#dualEvidence')).toHaveCount(0);
  if (review.evidence.rollback) {
    const proof = JSON.parse(await download('Download journal rollback evidence'));
    expect(proof).toEqual({
      ...review.evidence.rollback,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host journal rollback protection',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#rollbackEvidence')).toHaveCount(0);
  if (review.evidence.coordinator) {
    const proof = JSON.parse(await download('Download coordinator recovery evidence'));
    expect(proof).toEqual({
      ...review.evidence.coordinator,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host coordinator recovery',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#coordinatorEvidence')).toHaveCount(0);
  if (review.evidence.race) {
    const proof = JSON.parse(await download('Download concurrency evidence'));
    expect(proof).toEqual({
      ...review.evidence.race,
      decision: 'BLOCKED',
      scope: 'Disposable PostgreSQL · same-host concurrent recovery',
      sourceFingerprint: review.sourceFingerprint,
      assessedAt: review.assessedAt,
      collectedAt: review.collectedAt,
    });
  } else await expect(page.locator('#raceEvidence')).toHaveCount(0);
});

test('acceptance desk reconciles locally, clears stale results and exports only redacted observations', async ({
  page,
}) => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
  const file = (name: string, body: unknown) => ({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(JSON.stringify(body)),
  });
  await page.goto('/#acceptance');
  await expect(page.locator('#groups > div')).toHaveCount(7);
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));
  const { release } = JSON.parse(await readFile('src/app/developer/licensing/v1/reference.json', 'utf8'));
  const packages = { ...release.packages, dotnet: release.source };
  const payload = [...Object.values<string>(packages), 'pom.xml', 'CHANGELOG.md'].map((name) =>
    file(name, 'private-fixture'),
  );
  const manifest = file('manifest.json', {
    profile: 'installation-v1',
    version: release.version,
    mode: 'source-rehearsal',
    publicationAuthorized: false,
    packages,
    protocolPassed: Object.keys(packages).filter((k) => k !== 'dotnet'),
    sha256: Object.fromEntries(payload.map((f) => [f.name, hash(f.buffer)])),
  });
  await page.getByLabel('Manifest SHA-256').fill(hash(manifest.buffer));
  await page.getByLabel('SDK package files').setInputFiles([...payload, manifest]);
  await page.getByRole('button', { name: 'Verify SDK bundle' }).click();
  await expect(page.locator('#sdkStatus')).toHaveText('Source rehearsal');
  const unit = (n: number) => ({
    unit: String(n).repeat(32),
    payer: 'a'.repeat(32),
    chargedMinor: 5500,
    refundedMinor: 5500 * n,
    debitCount: 1,
    refundCount: n,
    currency: 'NGN',
  });
  const finance = [unit(0), unit(1)],
    identity = finance.map((r) => ({ unit: r.unit, holder: r.payer, epoch: 1 }));
  const units = finance.map((r, i) => ({
    ...r,
    ...identity[i],
    currentHolders: 1,
    formerAccess: false,
    useAllowed: !i,
  }));
  const restored = structuredClone(units);
  restored[0].chargedMinor++;
  restored[1].holder = 'c'.repeat(32);
  const stamp = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
  const sample = { completed: 1000000, errors: 0, p50: 1, p95: 2, p99: 3 },
    window = { seconds: 1800, checks: sample, activations: sample, reports: 1, rightsViolations: 0 };
  const sourceSha = 'e'.repeat(40),
    domain = 'staging.example.test',
    digest = 'd'.repeat(64);
  const run = file('licensing-run.json', {
    sourceSha,
    tenantId: 1,
    productId: 2,
    channel: 'WALLET',
    stagingUrl: 'https://' + domain,
    startedAt: stamp(50),
    endedAt: stamp(1),
    snapshots: { config: digest, schema: digest, health: digest },
    lifecycle: {
      paymentConfirmed: true,
      replay: true,
      reversal: true,
      pause: true,
      tenantIsolation: true,
      privateDelivery: true,
      scannerOutage: true,
      notificationRecovery: true,
      restore: true,
      alertDelivery: true,
    },
    workload: {
      licenses: 1000000,
      sellers: 1000,
      replicas: 2,
      steady: window,
      burst: { ...window, seconds: 60 },
    },
  });
  const drill = file('licensing-rollback.json', {
    profile: 'personal-base-rollback-v1',
    runSha256: hash(run.buffer),
    finance,
    identity,
    paused: { at: stamp(10), units },
    restored: { at: stamp(5), units: restored },
    oldWriterFenced: true,
    newChargesWhilePaused: 0,
    pendingSettlements: 0,
  });
  const files = [
    run,
    drill,
    ...['config', 'health', 'schema', 'storage', 'email', 'staging-deployment-evidence'].map((n) =>
      file(n + '.json', { detail: 'private-fixture' }),
    ),
  ];
  const pin = hash(
    files
      .map((f) => f.name)
      .sort()
      .map((name) => hash(files.find((f) => f.name === name)!.buffer) + '  ' + name + '\n')
      .join(''),
  );
  await page.getByLabel('Staging domain').fill(domain);
  await page.getByLabel('Release commit').fill(sourceSha);
  await page.getByLabel('Evidence SHA-256').fill(pin);
  await page.getByLabel('Staging JSON files').setInputFiles(files);
  await page.getByRole('button', { name: 'Check evidence' }).click();
  await expect(page.locator('#stagingResult')).toContainText('payment effects differ');
  await expect(page.locator('#stagingResult')).toContainText('ownership epoch differs');
  const download = async (name: string) => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name }).click();
    return readFile(await (await pending).path(), 'utf8');
  };
  const text = await download('Download reviewer JSON');
  const report = JSON.parse(text);
  expect(report).toMatchObject({
    decision: 'BLOCKED',
    productionAuthorized: false,
    publicationAuthorized: false,
    sdk: { packages: 4, nativeVerified: false },
    staging: { reconciliation: { units: 2, issues: ['settlement', 'ownership'] } },
  });
  expect(report.staging.blockers).not.toContain('evidence_pin');
  const brief = await download('Download reviewer brief');
  expect(brief).toContain('BLOCKED');
  for (const value of [domain, sourceSha, finance[0].payer, pin, 'private-fixture', hash(manifest.buffer)])
    expect(text + brief).not.toContain(value);
  await page.getByLabel('Evidence SHA-256').fill(digest);
  await expect(page.locator('#stagingStatus')).toHaveText('Not checked');
  await page.locator('#sdkForm button[type=reset]').click();
  expect(JSON.parse(await download('Download reviewer JSON'))).toMatchObject({ staging: null, sdk: null });
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(requests).toEqual([]);
  await page.route('**/acceptance-drift', (route) => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Compare again' }).click();
  await expect(page.locator('#driftLabel')).toContainText('unavailable');
  expect(JSON.parse(await download('Download reviewer JSON')).drift).toBeNull();
});

test('enterprise rehearsal isolates replay faults and never promotes a local fixture', async ({ page }) => {
  const { readFile } = await import('node:fs/promises');
  await page.goto('/#acceptance');
  await expect(page.locator('#groups > div')).toHaveCount(7);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const run = page.getByRole('button', { name: 'Run rehearsal' });
  const download = async (name: string) => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name }).click();
    return readFile(await (await pending).path(), 'utf8');
  };
  await run.click();
  await expect(page.locator('#enterpriseResult')).toContainText('6 of 6 controls match');
  const sample = await download('Download fixture');
  await page.getByLabel('Recovery scenario').selectOption('allocation');
  await expect(page.locator('#enterpriseResult')).toBeEmpty();
  await run.click();
  await expect(page.locator('.enterprise-checks>div').filter({ hasText: 'Mixed order' })).toContainText(
    'Mismatch',
  );
  const report = JSON.parse(await download('Download reviewer JSON'));
  expect(report).toMatchObject({
    productionAuthorized: false,
    staging: null,
    enterprise: { synthetic: true, scenario: 'allocation', matched: false, failures: ['basket'] },
  });
  expect(JSON.stringify(report)).not.toContain('amountMinor');
  await page.getByText('Check a saved fixture').click();
  const load = async (text: string) =>
    page
      .getByLabel('Enterprise fixture')
      .setInputFiles({ name: 'private.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await load(sample);
  await expect(page.locator('#enterpriseResult')).toContainText('Rehearsal matched');
  await load('{"private":"do-not-export"}');
  await expect(page.locator('#enterpriseResult')).toContainText('Invalid enterprise fixture');
  const brief = await download('Download reviewer brief');
  expect(brief).toContain('invalid_evidence');
  expect(brief).not.toContain('do-not-export');
  await page.getByRole('button', { name: 'Clear fixture' }).click();
  await run.click();
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(requests).toEqual([]);
});
