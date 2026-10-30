import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import serviceCatalogue from '../src/data/digitalServicesCatalog.json';
import { PLANNED_SERVICES, classifyServiceComparison, classifyServiceQuestion, matchPlannedService, matchPlannedServices } from '../src/services/serviceCatalogue.js';

/**
 * The digital-services catalogue the WEBSITE publishes
 * (`frontend/src/components/digital-services/catalog.ts`) is the source of
 * truth for what the assistant may talk about. These tests keep the generated
 * backend snapshot in step with it, and pin the language rules that decide
 * whether a message is about a published service at all.
 */
const liveUrl = new URL('../../frontend/src/components/digital-services/catalog.ts', import.meta.url);

function loadLiveCatalogue(): Array<{ slug: string; name: string; group: string }> {
  const code = ts.transpileModule(readFileSync(liveUrl, 'utf8'), {
    compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  vm.runInNewContext(code, { exports, require: (specifier: string) => { throw new Error(`Unexpected dependency ${specifier}`); } }, { filename: liveUrl.pathname });
  const groups = exports.groups as Array<{ title: string; items: Array<[string, string, string, string]> }>;
  return groups.flatMap(group => group.items.map(item => ({ slug: item[0], name: item[1], group: group.title })));
}

const live = loadLiveCatalogue();

describe('the published digital-services catalogue', () => {
  it('is complete and every entry is usable', () => {
    expect(live.length).toBeGreaterThan(15);
    expect(PLANNED_SERVICES.length).toBe(live.length);
    expect(new Set(PLANNED_SERVICES.map(service => service.slug)).size).toBe(PLANNED_SERVICES.length);
    for (const service of PLANNED_SERVICES) {
      expect(service.name.trim().length).toBeGreaterThan(1);
      expect(service.description.trim().length).toBeGreaterThan(10);
      expect(service.group.trim().length).toBeGreaterThan(1);
    }
  });

  it('matches the website entry for entry, including the generated file', () => {
    const snapshot = (serviceCatalogue as Array<{ title: string; items: Array<{ slug: string; name: string }> }>)
      .flatMap(group => group.items.map(item => ({ slug: item.slug, name: item.name, group: group.title })));
    const key = (row: { slug: string; name: string; group: string }) => `${row.group}|${row.slug}|${row.name}`;
    expect(snapshot.map(key).sort()).toEqual(live.map(key).sort());
  });

  it('exposes every service by its own name', () => {
    for (const service of PLANNED_SERVICES) {
      expect(matchPlannedService(`Tell me about ${service.name}`)?.slug).toBe(service.slug);
    }
  });

  it('prefers the longer name, so Bulk SMS is never plain SMS', () => {
    expect(matchPlannedService('How do I send bulk sms?')?.slug).toBe('bulk-sms');
    expect(matchPlannedService('Is bulk sms available?')?.slug).toBe('bulk-sms');
    expect(matchPlannedService('Can I order plain sms?')?.slug).toBe('sms');
  });

  it('treats buying and asking as different intents', () => {
    expect(classifyServiceQuestion('What is Airtime?')).toEqual(expect.objectContaining({ purchase: false }));
    expect(classifyServiceQuestion('How do I send bulk SMS?')).toEqual(expect.objectContaining({ purchase: false }));
    expect(classifyServiceQuestion('Where do I pay my electricity bill?')).toEqual(expect.objectContaining({ purchase: false }));
    expect(classifyServiceQuestion('How does data work?')).toEqual(expect.objectContaining({ purchase: false }));
  });

  it('does not answer for services the website never published', () => {
    expect(matchPlannedService('Do you sell tractors?')).toBeUndefined();
    expect(classifyServiceQuestion('What is the weather?')).toBeUndefined();
  });

  it('keeps account, notification and identity wording on its normal route', () => {
    for (const message of [
      'How do I change my email?',
      'Update my notification settings',
      'Email me the receipt',
      'Where is my email address?',
      'Send me a reminder text',
    ]) {
      expect(classifyServiceQuestion(message), message).toBeUndefined();
    }
  });

  it('finds every service a message names, without double-counting', () => {
    expect(matchPlannedServices('compare bulk sms and whatsapp').map(service => service.slug).sort()).toEqual(['bulk-sms', 'whatsapp']);
    expect(matchPlannedServices('bulk sms').map(service => service.slug)).toEqual(['bulk-sms']);
  });

  it('only treats a comparison as a service comparison when two are named', () => {
    expect(classifyServiceComparison('Compare airtime and data')?.map(service => service.slug).sort()).toEqual(['airtime', 'data']);
    expect(classifyServiceComparison('Compare airtime')).toBeUndefined();
    expect(classifyServiceComparison('Compare iPhone and Samsung')).toBeUndefined();
    expect(classifyServiceComparison('What is airtime?')).toBeUndefined();
  });

  it('resolves a follow-up against the service in context', () => {
    const question = classifyServiceQuestion('How do I use it?', 'bulk-sms');
    expect(question?.service.slug).toBe('bulk-sms');
    expect(classifyServiceQuestion('How do I use it?')).toBeUndefined();
  });
});
