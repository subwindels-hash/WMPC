// Local rehearsal only. No developer account, production grant or publisher integration.
import { randomUUID } from 'node:crypto';

const steps = [
  'setup',
  'activate',
  'expire',
  'renew',
  'coverage',
  'updates',
  'download',
  'release',
  'recover',
];
const configuration =
  /^(register|configure [1-5]) ([a-z][a-z0-9-]{2,23}) (typescript|python|php|java|dotnet) (atlas|ledger|studio) (7|10|30)$/;
const action = /^(run|submit|withdraw|revoke|archive) ([1-5])$/;
const review = /^(inspect|approve|changes) ([a-f0-9]{32})$/;
const lifetime = 30 * 60 * 1000;
const error = (error) => ({ error });

export function registry() {
  const portfolios = new Map();
  const inspections = new WeakMap();
  function get(handle) {
    const book = portfolios.get(handle);
    if (book && book.expires <= Date.now()) portfolios.delete(handle);
    return portfolios.get(handle);
  }
  function record(book, app, event) {
    book.revision = randomUUID();
    app.history.unshift({
      time: Date.now(),
      version: app.version,
      language: app.language,
      product: app.product,
      days: app.days,
      event,
    });
    app.history.length = Math.min(20, app.history.length);
  }
  function execute(handle, revision, input, available) {
    if (/[\r\n]/.test(input)) return error('INVALID_COMMAND');
    const decision = review.exec(input);
    if (decision) {
      const [, op, code] = decision;
      for (const owner of portfolios.keys()) {
        if (owner === handle) continue;
        const book = get(owner);
        const app = book?.apps.find((item) => item.status === 'Submitted' && item.code === code);
        if (!app) continue;
        if (op === 'inspect') {
          inspections.set(app, { handle, code });
          const { name, language, product, days, version, evidence } = app;
          return { review: { name, language, product, days, version, evidence } };
        }
        const inspection = inspections.get(app);
        if (inspection?.code !== code || inspection.handle !== handle) return error('REVIEW_UNAVAILABLE');
        inspections.delete(app);
        delete app.code;
        app.status = op === 'approve' ? 'Sandbox approved' : 'Changes requested';
        record(book, app, app.status);
        return {};
      }
      return error('REVIEW_UNAVAILABLE');
    }
    let book = get(handle);
    if ((book?.revision ?? null) !== revision) return error('STALE');
    const config = configuration.exec(input);
    if (config) {
      const [, op, name, language, product, duration] = config;
      const days = Number(duration);
      const id = Number(op.split(' ')[1]);
      if (book?.apps.some((a) => a.name === name && a.id !== id)) return error('DUPLICATE');
      if (op === 'register') {
        if (!book) {
          if (portfolios.size >= 32) return error('REGISTRY_LIMIT');
          book = { apps: [], expires: Date.now() + lifetime };
          portfolios.set(handle, book);
          const entry = book;
          setTimeout(() => {
            if (portfolios.get(handle) === entry) portfolios.delete(handle);
          }, lifetime).unref();
        }
        if (book.apps.length >= 5) return error('REGISTRY_LIMIT');
        const app = {
          id: book.apps.length + 1,
          name,
          language,
          product,
          days,
          version: 1,
          status: 'Draft',
          history: [],
        };
        book.apps.push(app);
        record(book, app, 'Registered');
      } else {
        const app = book?.apps[id - 1];
        if (!app || ['Running', 'Submitted', 'Archived'].includes(app.status))
          return error('INVALID_TRANSITION');
        if (app.name === name && app.language === language && app.product === product && app.days === days)
          return error('UNCHANGED');
        Object.assign(app, { name, language, product, days, version: app.version + 1, status: 'Draft' });
        delete app.evidence;
        record(book, app, 'Configuration changed');
      }
      return {};
    }
    const match = action.exec(input);
    if (!match) return error('INVALID_COMMAND');
    const [, op, id] = match;
    const app = book?.apps[+id - 1];
    if (!app || ['Running', 'Archived'].includes(app.status)) return error('INVALID_TRANSITION');
    if (op === 'run' && !['Submitted', 'Sandbox approved'].includes(app.status)) {
      if (!available) return error('CAPACITY');
      if (book.expires - Date.now() < 360000) return error('EXPIRING');
      app.status = 'Running';
      delete app.evidence;
      record(book, app, 'Checks started');
      // Only the owning worker's close event can attest results. An abandoned,
      // incomplete or unclean run never inherits a previous pass.
      return {
        run: {
          name: app.name,
          command: `guide ${app.language} ${app.product} ${app.days}`,
          finish(guide, clean, ended) {
            if (get(handle) !== book || app.status !== 'Running') return;
            const passed = steps.every((step, i) => guide?.passed?.[i] === step);
            const ok =
              clean &&
              ended &&
              passed &&
              guide.passed.length === steps.length &&
              guide.failed === null &&
              guide.next === null &&
              guide.language === app.language &&
              guide.product === app.product &&
              guide.days === app.days;
            app.status = ok ? 'Ready' : !clean || guide?.failed ? 'Failed' : 'Incomplete';
            if (ok)
              app.evidence = { checks: steps.length, version: app.version, reset: true, time: Date.now() };
            record(
              book,
              app,
              ok
                ? '9 checks passed · teardown verified'
                : !clean
                  ? 'Cleanup unconfirmed'
                  : guide?.failed
                    ? `Failed: ${guide.failed}`
                    : 'Run incomplete',
            );
          },
        },
      };
    }
    if (op === 'submit' && app.status === 'Ready' && app.evidence?.version === app.version) {
      app.status = 'Submitted';
      app.code = randomUUID().replaceAll('-', '');
    } else if (op === 'withdraw' && app.status === 'Submitted') {
      inspections.delete(app);
      delete app.code;
      app.status = 'Ready';
    } else if (op === 'revoke' && app.status === 'Sandbox approved') {
      app.status = 'Revoked';
      delete app.evidence;
    } else if (op === 'archive' && !['Submitted', 'Sandbox approved'].includes(app.status)) {
      app.status = 'Archived';
      delete app.evidence;
    } else return error('INVALID_TRANSITION');
    record(book, app, op === 'withdraw' ? 'Submission withdrawn' : app.status);
    return {};
  }
  return { get, execute };
}
