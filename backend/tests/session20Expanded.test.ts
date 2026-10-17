import { describe, it, expect } from 'vitest';
import { buildCustomerCareRoster, routeToAgent, agentHealthScore, memoryRecall, validateAgentPermission, taskCost, supervisorReview, cosineSimilarity, visualProductDiscovery } from '../src/services/aiAgentOs.service.js';
import { generateDid, credentialStatus, verifyCredentialProof, trustChainScore, walletScopes, revocationId } from '../src/services/digitalIdentity.service.js';
import { assetLifecycle, maintenanceDue, straightLineDepreciation, assetUtilization, auditScore } from '../src/services/enterpriseAsset.service.js';
import { clauseCoverage, contractRiskScore, renewalNoticeWindow, obligationStatus } from '../src/services/contractLifecycle.service.js';
import { similarityScore, duplicateCandidate, qualityScore, mergePlan, recordStewardship } from '../src/services/masterData.service.js';
import { policyEffective, enforcementCheck, approvalChain, evidenceChain, complianceSummary, aiComplianceAssistant } from '../src/services/policyManagement.service.js';
import { contentTypeByExtension, tagConfidence, classificationScore, transcodeProgress, copyrightCheck, moderationFlag } from '../src/services/contentIntelligence.service.js';
import { workspacePermission, sessionTypeValid, messageSanitize, presenceState, aiMeetingSummary } from '../src/services/collaboration.service.js';
import { syncStrategy, conflictResolution, queueBackoff, bandwidthOptimization, cacheFreshness } from '../src/services/edgeOffline.service.js';
import { parseCommand, routeIntent, buildCommandDispatchPlan, alertSeverityScore, widgetLayout, executiveSummary } from '../src/services/commandCenter.service.js';

// Session 20 — pure-helper verification for all ten Steps 181–190 (no DB)

describe('Step 181 AI Agent OS', () => {
  it('buildCustomerCareRoster produces 200 fixed-identity agents across 9 departments', () => {
    const roster = buildCustomerCareRoster();
    expect(roster).toHaveLength(200);
    const depts = new Set(roster.map(a => a.department));
    expect(depts.size).toBe(9);
    expect(depts.has('Marketplace Support')).toBe(true);
    expect(depts.has('Dispute & Escalation')).toBe(true);
    expect(roster[0].languages.length).toBeGreaterThan(0);
    expect(roster[0].escalation).toBeTruthy();
  });
  it('routeToAgent matches intent keywords with confidence', () => {
    const depts = [{ slug: 'order-support', routing_intents: ['order status', 'my order', 'tracking'] }, { slug: 'payment-support', routing_intents: ['payment', 'refund'] }];
    expect(routeToAgent('my order is delayed, where is the tracking?', depts).departmentSlug).toBe('order-support');
    expect(routeToAgent('I need a refund for a failed payment', depts).departmentSlug).toBe('payment-support');
    expect(routeToAgent('hello', depts)).toEqual({ departmentSlug: null, confidence: 10 });
  });
  it('agentHealthScore thresholds', () => {
    expect(agentHealthScore([])).toEqual({ score: 90, status: 'HEALTHY' });
    expect(agentHealthScore([{ success_rate: 96, avg_latency_ms: 800 }]).status).toBe('HEALTHY');
    expect(agentHealthScore([{ success_rate: 70, avg_latency_ms: 6000 }]).status).toBe('UNHEALTHY');
    expect(agentHealthScore([{ success_rate: 85, avg_latency_ms: 3200 }]).status).toBe('DEGRADED'); // 100 - (90-85)*2 - 8 = 82
  });
  it('memoryRecall scores by keyword + importance', () => {
    const m = memoryRecall([{ key: 'order_1042_status', value: 'refund approved', importance: 8 }], 'order');
    expect(m[0].key).toBe('order_1042_status');
    expect(m[0].score).toBeGreaterThan(20);
    expect(memoryRecall([{ key: 'a', value: 'x', importance: 1 }], 'zzz')).toEqual([]);
  });
  it('validateAgentPermission exact + wildcard', () => {
    expect(validateAgentPermission([{ resource: 'orders', action: 'read' }], 'orders', 'read')).toBe(true);
    expect(validateAgentPermission([{ resource: 'orders', action: 'read' }], 'orders', 'write')).toBe(false);
    expect(validateAgentPermission([{ resource: 'orders', action: '*' }], 'orders', 'write')).toBe(true);
  });
  it('taskCost + supervisorReview', () => {
    expect(taskCost(10, 0.5)).toBe(5);
    const pass = supervisorReview({ input: {}, output: 'short ok' }, { maxOutputLength: 100, bannedTerms: [] });
    expect(pass.pass).toBe(true);
    const fail = supervisorReview({ input: {}, output: 'guaranteed refund immediately!!!' }, { bannedTerms: ['guaranteed'] });
    expect(fail.pass).toBe(false);
  });
  it('cosineSimilarity + visualProductDiscovery', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    const v = visualProductDiscovery([1, 0, 0, 0], [
      { product_id: 1, name: 'A', embedding: [1, 0, 0, 0], price: 100 },
      { product_id: 2, name: 'B', embedding: [0.5, 0.5, 0, 0], price: 50 },
      { product_id: 3, name: 'C', embedding: [0.9, 0.1, 0, 0], price: 300 },
    ]);
    expect(v[0].product_id).toBe(1);
    expect(v[0].matchType).toBe('lookalike');
    expect(v.map(x => x.matchType)).toEqual(expect.arrayContaining(['cheaper', 'premium']));
  });
});

describe('Step 182 digital identity', () => {
  it('generateDid + revocationId format', () => {
    expect(generateDid(1)).toMatch(/^did:wmpc:/);
    expect(generateDid(999)).toMatch(/^did:wmpc:/);
    expect(revocationId()).toMatch(/^rev_/);
    expect(revocationId()).not.toBe(revocationId()); // crypto-random uniqueness
  });
  it('credentialStatus', () => {
    expect(credentialStatus({ status: 'VALID' })).toBe('VALID');
    expect(credentialStatus({ status: 'REVOKED' })).toBe('REVOKED');
    expect(credentialStatus({ status: 'VERIFIED', expires_at: new Date('2020-01-01') })).toBe('EXPIRED');
  });
  it('verifyCredentialProof', () => {
    expect(verifyCredentialProof({ sig: 'x', alg: 'Dilithium' }, { sig: 'x', alg: 'Dilithium' }).valid).toBe(true);
    expect(verifyCredentialProof({ sig: 'y', alg: 'Dilithium' }, { sig: 'x', alg: 'Dilithium' }).reasons).toContain('proof.sig mismatch');
  });
  it('trustChainScore decays + validity', () => {
    const t = trustChainScore([{ depth: 0, trust_score: 90 }, { depth: 1, trust_score: 80 }, { depth: 2, trust_score: 70 }]);
    expect(t.valid).toBe(true);
    expect(t.score).toBeLessThan(80);
    expect(trustChainScore([]).valid).toBe(false);
    expect(trustChainScore([{ depth: 0, trust_score: 30 }]).valid).toBe(false);
  });
  it('walletScopes', () => {
    expect(walletScopes([{ type: 'passport' }, { type: 'license', status: 'REVOKED' }])).toEqual({ total: 2, valid: 1, expiring: 0 });
  });
});

describe('Step 183 enterprise asset management', () => {
  it('assetLifecycle states', () => {
    expect(assetLifecycle('AVAILABLE', 'ACTIVE')).toEqual({ state: 'AVAILABLE', needsAttention: false });
    expect(assetLifecycle('MAINTENANCE', 'ACTIVE')).toEqual({ state: 'IN_MAINTENANCE', needsAttention: false });
    expect(assetLifecycle('AVAILABLE', 'RETIRED')).toEqual({ state: 'RETIRED', needsAttention: false });
    const stale = assetLifecycle('AVAILABLE', 'ACTIVE', new Date(Date.now() - 200 * 86400000));
    expect(stale.state).toBe('MAINTENANCE_OVERDUE');
    expect(stale.needsAttention).toBe(true);
  });
  it('maintenanceDue', () => {
    expect(maintenanceDue(new Date(Date.now() - 86400000))).toBe('OVERDUE');
    expect(maintenanceDue(new Date(Date.now() + 86400000))).toBe('SCHEDULED');
    expect(maintenanceDue(new Date())).toBe('DUE_TODAY');
  });
  it('straightLineDepreciation', () => {
    const d = straightLineDepreciation(1000000, 100000, 5, 2);
    expect(d.annualRate).toBe(180000);
    expect(d.accumulated).toBe(360000);
    expect(d.currentValue).toBe(640000);
  });
  it('assetUtilization + auditScore', () => {
    expect(assetUtilization({ capacity: 10, currentLoad: 10 })).toEqual({ utilizationPct: 100, underutilized: false, overCapacity: false });
    expect(assetUtilization({ capacity: 10, currentLoad: 2 }).underutilized).toBe(true);
    expect(assetUtilization({ capacity: 10, currentLoad: 12 }).overCapacity).toBe(true);
    expect(auditScore([{ severity: 'critical' }]).needsAction).toBe(true);
    expect(auditScore([{ severity: 'low' }])).toEqual({ score: 100, needsAction: false });
  });
});

describe('Step 184 contract lifecycle', () => {
  it('clauseCoverage', () => {
    const c = clauseCoverage([{ category: 'payment' }, { category: 'delivery' }], ['payment', 'delivery', 'termination']);
    expect(c.pct).toBe(67);
    expect(c.missing).toEqual(['termination']);
  });
  it('contractRiskScore', () => {
    const r = contractRiskScore({ status: 'EXECUTED', end_date: new Date(Date.now() - 86400000), value: 1000 }, []);
    expect(r.score).toBe(60);
    expect(r.level).toBe('MEDIUM');
    const o = contractRiskScore({ status: 'EXECUTED', end_date: null, value: 1 }, [{ status: 'OVERDUE' }, { status: 'OVERDUE' }]);
    expect(o.score).toBe(40);
    expect(o.reasons).toContain('2 overdue obligations');
    expect(contractRiskScore({ status: 'EXECUTED', end_date: null, value: 1 }, []).level).toBe('LOW');
  });
  it('renewalNoticeWindow', () => {
    expect(renewalNoticeWindow(new Date(Date.now() + 45 * 86400000), 30).action).toBe('RENEW');
    expect(renewalNoticeWindow(new Date(Date.now() + 15 * 86400000), 30).action).toBe('NOTICE');
    expect(renewalNoticeWindow(new Date(Date.now() - 86400000), 30).action).toBe('EXPIRED');
    expect(renewalNoticeWindow(new Date(Date.now() + 200 * 86400000), 30).action).toBe('NONE');
  });
  it('obligationStatus auto-overdue', () => {
    expect(obligationStatus(new Date(Date.now() - 86400000), 'OPEN')).toBe('OVERDUE');
    expect(obligationStatus(new Date(Date.now() + 86400000), 'OPEN')).toBe('OPEN');
    expect(obligationStatus(null, 'COMPLETED')).toBe('COMPLETED');
  });
});

describe('Step 185 master data management', () => {
  it('similarityScore Jaccard', () => {
    const s = similarityScore({ name: 'Adaeze Nnamdi', email: 'a@b.com' }, { name: 'Adaeze Nnamdi', email: 'a@b.com' }, ['name', 'email']);
    expect(s.score).toBe(100);
    expect(s.matched).toEqual(['name', 'email']);
    expect(similarityScore({ name: 'Ada' }, { name: 'Bisi' }, ['name']).score).toBe(0);
  });
  it('duplicateCandidate threshold', () => {
    const dups = duplicateCandidate([
      { id: 1, fields: { name: 'Adaeze Nnamdi', email: 'a@b.com' } },
      { id: 2, fields: { name: 'Adaeze Nnamdi', email: 'a@b.com' } },
      { id: 3, fields: { name: 'Bisi Ogun', email: 'x@y.com' } },
    ], 70);
    expect(dups).toHaveLength(1);
    expect(dups[0]).toMatchObject({ recordA: 1, recordB: 2 });
  });
  it('qualityScore + mergePlan + recordStewardship', () => {
    expect(qualityScore({ completeness: 100, accuracy: 95, consistency: 90, timeliness: 85 })).toBe(93);
    expect(qualityScore({})).toBe(50);
    const m = mergePlan({ name: 'A', email: 'a@b.com' }, { email: 'new@b.com', phone: '+234' });
    expect(m.merged.phone).toBe('+234');
    expect(m.conflicts).toEqual(['email']);
    expect(recordStewardship({ status: 'ACTIVE', quality_score: 90 }).action).toBe('NO_ACTION');
    expect(recordStewardship({ status: 'PENDING', quality_score: 90 }).action).toBe('REVIEW');
  });
});

describe('Step 186 policy management', () => {
  it('policyEffective', () => {
    expect(policyEffective({ status: 'ENFORCED' })).toBe(true);
    expect(policyEffective({ status: 'APPROVED', effective_from: new Date('2020-01-01') })).toBe(true);
    expect(policyEffective({ status: 'APPROVED', effective_from: new Date('2030-01-01') })).toBe(false);
    expect(policyEffective({ status: 'DRAFT' })).toBe(false);
  });
  it('enforcementCheck + approvalChain', () => {
    const ec = enforcementCheck([{ rule: 'a', passed: true }, { rule: 'b', passed: false }]);
    expect(ec.compliancePct).toBe(50);
    expect(ec.failed).toEqual(['b']);
    expect(approvalChain([{ level: 1, status: 'APPROVED' }, { level: 2, status: 'PENDING' }])).toEqual({ currentLevel: 2, complete: false, pendingLevels: [2] });
    expect(approvalChain([{ level: 1, status: 'APPROVED' }]).complete).toBe(true);
  });
  it('evidenceChain + complianceSummary + AI assistant', () => {
    expect(evidenceChain([{ evidence_type: 'document', status: 'VERIFIED' }])).toEqual({ verified: 1, total: 1, complete: true });
    expect(evidenceChain([]).complete).toBe(false);
    const s = complianceSummary([{ regulation: 'GDPR', status: 'PASSED' }, { regulation: 'NDPR', status: 'IN_PROGRESS' }, { regulation: 'PCI', status: 'FAILED' }]);
    expect(s.pct).toBe(33);
    expect(aiComplianceAssistant({ name: 'X', category: 'security', status: 'APPROVED' }, 0).confidence).toBe(90);
    expect(aiComplianceAssistant({ name: 'X', category: 'security', status: 'APPROVED' }, 12).recommendation).toContain('Immediate');
  });
});

describe('Step 187 content intelligence', () => {
  it('contentTypeByExtension', () => {
    expect(contentTypeByExtension('hero.mp4')).toBe('VIDEO');
    expect(contentTypeByExtension('photo.png')).toBe('IMAGE');
    expect(contentTypeByExtension('audio.mp3')).toBe('AUDIO');
    expect(contentTypeByExtension('report.pdf')).toBe('DOCUMENT');
  });
  it('tagConfidence blends human review', () => {
    expect(tagConfidence(88, 0, 0)).toBe(88);
    expect(tagConfidence(80, 4, 4)).toBeGreaterThan(80);
    expect(tagConfidence(80, 4, 0)).toBeLessThan(80);
  });
  it('classificationScore + transcodeProgress + copyrightCheck + moderationFlag', () => {
    expect(classificationScore([{ classification: 'product_video', confidence: 92 }]).top).toBe('product_video');
    expect(classificationScore([]).top).toBeNull();
    const tp = transcodeProgress([{ status: 'DONE', progress: 100 }, { status: 'RUNNING', progress: 50 }, { status: 'QUEUED', progress: 0 }]);
    expect(tp).toMatchObject({ running: 1, done: 1, failed: 0 });
    expect(copyrightCheck({ copyright_owner: 'WINDELS', license: 'CC-BY' }).ok).toBe(true);
    expect(copyrightCheck({ copyright_owner: null, license: null }).ok).toBe(false);
    expect(copyrightCheck({ copyright_owner: 'X', license: 'UNLICENSED' }).ok).toBe(false);
    expect(moderationFlag('buy now!', ['buy now']).flagged).toBe(true);
  });
});

describe('Step 188 collaboration', () => {
  it('workspacePermission matrix', () => {
    expect(workspacePermission('OWNER', 'delete')).toBe(true);
    expect(workspacePermission('ADMIN', 'invite')).toBe(true);
    expect(workspacePermission('ADMIN', 'delete')).toBe(false);
    expect(workspacePermission('MEMBER', 'record')).toBe(true);
    expect(workspacePermission('MEMBER', 'manage')).toBe(false);
    expect(workspacePermission('GUEST', 'message')).toBe(true);
    expect(workspacePermission('GUEST', 'invite')).toBe(false);
  });
  it('sessionTypeValid + messageSanitize', () => {
    expect(sessionTypeValid('VIDEO')).toBe(true);
    expect(sessionTypeValid('NOT_A_TYPE')).toBe(false);
    expect(messageSanitize('  ').ok).toBe(false);
    expect(messageSanitize('a'.repeat(5000)).ok).toBe(false);
    expect(messageSanitize('hello world').trimmed).toBe('hello world');
  });
  it('presenceState + aiMeetingSummary', () => {
    expect(presenceState(['1', '3'], [1, 2, 3, 4])).toEqual({ online: 2, offline: 2, presencePct: 50 });
    const s = aiMeetingSummary([{ content: 'todo: escalate', user_id: 1 }, { content: 'please action refunds', user_id: 2 }]);
    expect(s.participants).toBe(2);
    expect(s.actionItems.length).toBeGreaterThan(0);
    expect(aiMeetingSummary([]).summary).toContain('No messages');
  });
});

describe('Step 189 edge computing & offline', () => {
  it('syncStrategy modes', () => {
    expect(syncStrategy({ status: 'OFFLINE', sync_mode: 'PUSH' }, 0).strategy).toBe('DEFERRED');
    expect(syncStrategy({ status: 'ONLINE', sync_mode: 'PUSH' }, 5).strategy).toBe('IMMEDIATE');
    expect(syncStrategy({ status: 'ONLINE', sync_mode: 'HYBRID' }, 200).strategy).toBe('BATCH');
    expect(syncStrategy({ status: 'ONLINE', sync_mode: 'MANUAL' }, 0).strategy).toBe('DEFERRED');
  });
  it('conflictResolution policies', () => {
    expect(conflictResolution({ a: 1 }, { a: 2 }, 'LOCAL_WINS').payload).toEqual({ a: 1 });
    expect(conflictResolution({ a: 1 }, { a: 2 }, 'REMOTE_WINS').payload).toEqual({ a: 2 });
    const merged = conflictResolution({ a: 1, b: 1 }, { a: 2, c: 3 }, 'MERGE');
    expect(merged.payload).toEqual({ a: 1, b: 1, c: 3 });
    expect(conflictResolution({}, {}, 'MANUAL').needsManual).toBe(true);
  });
  it('queueBackoff exponential cap', () => {
    expect(queueBackoff(0)).toBe(1000);
    expect(queueBackoff(3)).toBe(8000);
    expect(queueBackoff(10)).toBe(60000);
  });
  it('bandwidthOptimization + cacheFreshness', () => {
    expect(bandwidthOptimization(1000, 'WIFI').compress).toBe(false);
    expect(bandwidthOptimization(6000000, 'WIFI').compress).toBe(true);
    expect(bandwidthOptimization(1000, '3G').delayMs).toBe(2000);
    expect(cacheFreshness(new Date(), 60).fresh).toBe(true);
    expect(cacheFreshness(new Date(Date.now() - 120000), 60).fresh).toBe(false);
  });
});

describe('Step 190 command center', () => {
  it('parseCommand maps phrases to intents', () => {
    expect(parseCommand('Show me the declining vendors please').intent).toBe('show_declining_vendors');
    expect(parseCommand('freeze account 42').intent).toBe('freeze_account');
    expect(parseCommand('create coupons for the sale').intent).toBe('create_coupon');
    expect(parseCommand('generate revenue report').intent).toBe('revenue_report');
    expect(parseCommand('hello there').intent).toBeNull();
  });
  it('routeIntent maps to existing modules', () => {
    expect(routeIntent('show_declining_vendors')).toEqual({ module: 'vendor-success', endpoint: '/api/v1/vendor-success/performance' });
    expect(routeIntent('create_coupon').module).toBe('coupons');
    expect(routeIntent(null)).toEqual({ module: null, endpoint: null });
    expect(buildCommandDispatchPlan('freeze_account', { id: 42 }).actionType).toBe('MUTATION_DISPATCH');
    expect(buildCommandDispatchPlan('agent_status').actionType).toBe('LIVE_QUERY_DISPATCH');
  });
  it('alertSeverityScore', () => {
    expect(alertSeverityScore([{ severity: 'CRITICAL', status: 'ACTIVE' }])).toMatchObject({ score: 75, criticalOpen: 1, level: 'RED' });
    expect(alertSeverityScore([{ severity: 'HIGH', status: 'ACTIVE' }, { severity: 'HIGH', status: 'ACTIVE' }, { severity: 'HIGH', status: 'ACTIVE' }]).level).toBe('AMBER');
    expect(alertSeverityScore([]).level).toBe('GREEN');
  });
  it('widgetLayout + executiveSummary', () => {
    const w = widgetLayout([{ widget_type: 'KPI' }, { widget_type: 'HEATMAP' }, { widget_type: 'MAP' }]);
    expect(w[1].colSpan).toBe(2);
    expect(w[0].colSpan).toBe(1);
    const e = executiveSummary([{ label: 'Revenue', value: 1000, trend: 'up' }]);
    expect(e.highlights[0]).toContain('Revenue');
  });
});
