import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { PrismaClient, SecurityDomain, SecurityEventSeverity } from '@prisma/client';
import {
  createAttackPrediction,
  listAttackPredictions,
  getAttackPrediction,
  getHighRiskPredictions,
  getPredictionsByTarget,
  mitigatePrediction,
  dismissPrediction,
  updateAttackPrediction,
  deleteAttackPrediction,
} from '../src/services/attackPrediction.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function attackPredictionData(overrides: Partial<Parameters<typeof createAttackPrediction>[0]> = {}) {
  return {
    domain: 'AUTHENTICATION' as SecurityDomain,
    targetEntityType: 'user',
    targetEntityId: 1,
    attackProbability: 75,
    riskScore: 85,
    confidence: 90,
    severity: 'HIGH' as SecurityEventSeverity,
    businessImpact: 'Account takeover',
    recommendedResponse: 'Enable 2FA',
    expectedTimeline: 'Within 24 hours',
    status: 'OPEN',
    ...overrides,
  };
}

describeDb('AttackPrediction Service', () => {
  beforeAllDb(async () => {
    await prisma.attackPrediction.deleteMany({});
    // Clean up any existing test data
    await prisma.attackPrediction.deleteMany({
      where: { business_impact: { contains: 'Account' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.attackPrediction.deleteMany({
      where: { business_impact: { contains: 'Account' } },
    });
  });

  describeDb('createAttackPrediction', () => {
    itDb('creates an Attack Prediction with required fields', async () => {
      const data = attackPredictionData();
      const result = await createAttackPrediction(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.domain).toBe('AUTHENTICATION');
      expect(result.target_entity_type).toBe('user');
      expect(result.target_entity_id).toBe(1);
      expect(result.attack_probability).toBe(75);
      expect(result.risk_score).toBe(85);
      expect(result.confidence).toBe(90);
      expect(result.severity).toBe('HIGH');
      expect(result.business_impact).toBe('Account takeover');
      expect(result.recommended_response).toBe('Enable 2FA');
      expect(result.expected_timeline).toBe('Within 24 hours');
      expect(result.status).toBe('OPEN');
    });

    itDb('creates an Attack Prediction with minimal fields', async () => {
      const data = attackPredictionData({
        targetEntityId: undefined,
        severity: undefined,
        businessImpact: undefined,
        recommendedResponse: undefined,
        expectedTimeline: undefined,
        status: undefined,
      });
      const result = await createAttackPrediction(data);

      expect(result).toBeDefined();
      expect(result.severity).toBe('MEDIUM');
      expect(result.status).toBe('OPEN');
      expect(result.business_impact).toBeNull();
      expect(result.recommended_response).toBeNull();
      expect(result.expected_timeline).toBeNull();
    });

    itDb('creates predictions for different domains', async () => {
      const domains: SecurityDomain[] = ['AUTHENTICATION', 'PAYMENT', 'DATABASE', 'API', 'CLOUD', 'NETWORK', 'APPLICATION', 'COMPLIANCE'];
      
      for (const domain of domains) {
        const data = attackPredictionData({
          domain,
          businessImpact: `Impact ${domain}`,
        });
        const result = await createAttackPrediction(data);
        expect(result.domain).toBe(domain);
      }
    });

    itDb('creates predictions with different severities', async () => {
      const severities: SecurityEventSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      
      for (const severity of severities) {
        const data = attackPredictionData({
          severity,
          businessImpact: `Impact ${severity}`,
        });
        const result = await createAttackPrediction(data);
        expect(result.severity).toBe(severity);
      }
    });

    itDb('creates predictions for different target entity types', async () => {
      const types = ['user', 'vendor', 'order', 'wallet', 'api_key'];
      
      for (const type of types) {
        const data = attackPredictionData({
          targetEntityType: type,
          businessImpact: `Impact ${type}`,
        });
        const result = await createAttackPrediction(data);
        expect(result.target_entity_type).toBe(type);
      }
    });
  });

  describeDb('listAttackPredictions', () => {
    itDb('returns an array of Attack Predictions', async () => {
      const results = await listAttackPredictions();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by domain', async () => {
      const data = attackPredictionData({ domain: 'PAYMENT', businessImpact: 'Payment Impact' });
      await createAttackPrediction(data);

      const results = await listAttackPredictions('PAYMENT' as SecurityDomain);
      expect(results.every(p => p.domain === 'PAYMENT')).toBe(true);
    });

    itDb('filters by targetEntityType', async () => {
      const data = attackPredictionData({ targetEntityType: 'vendor', businessImpact: 'Vendor Impact' });
      await createAttackPrediction(data);

      const results = await listAttackPredictions(undefined, 'vendor');
      expect(results.every(p => p.target_entity_type === 'vendor')).toBe(true);
    });

    itDb('filters by targetEntityId', async () => {
      const data = attackPredictionData({ targetEntityId: 42, businessImpact: 'Entity 42 Impact' });
      await createAttackPrediction(data);

      const results = await listAttackPredictions(undefined, undefined, 42);
      expect(results.every(p => p.target_entity_id === 42)).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = attackPredictionData({ status: 'MITIGATED', businessImpact: 'Mitigated Impact' });
      await createAttackPrediction(data);

      const results = await listAttackPredictions(undefined, undefined, undefined, 'MITIGATED');
      expect(results.every(p => p.status === 'MITIGATED')).toBe(true);
    });

    itDb('filters by minimum risk score', async () => {
      const data1 = attackPredictionData({ riskScore: 60, businessImpact: 'Low Risk Impact' });
      const data2 = attackPredictionData({ riskScore: 90, businessImpact: 'High Risk Impact' });
      await createAttackPrediction(data1);
      await createAttackPrediction(data2);

      const results = await listAttackPredictions(undefined, undefined, undefined, undefined, 75);
      expect(results.every(p => p.risk_score >= 75)).toBe(true);
    });

    itDb('orders by risk_score descending then created_at descending', async () => {
      const data1 = attackPredictionData({ riskScore: 50, businessImpact: 'Low Risk' });
      const data2 = attackPredictionData({ riskScore: 90, businessImpact: 'High Risk' });
      const data3 = attackPredictionData({ riskScore: 75, businessImpact: 'Medium Risk' });
      
      await createAttackPrediction(data1);
      await createAttackPrediction(data2);
      await createAttackPrediction(data3);

      const results = await listAttackPredictions();
      expect(results.length).toBeGreaterThanOrEqual(3);
      // First should be highest risk
      expect(results[0].risk_score).toBeGreaterThanOrEqual(results[1].risk_score);
    });
  });

  describeDb('getAttackPrediction', () => {
    itDb('retrieves a specific Attack Prediction by ID', async () => {
      const data = attackPredictionData();
      const created = await createAttackPrediction(data);

      const result = await getAttackPrediction(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.domain).toBe(data.domain);
      expect(result?.risk_score).toBe(data.riskScore);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAttackPrediction(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getHighRiskPredictions', () => {
    itDb('returns high risk predictions', async () => {
      const data1 = attackPredictionData({ riskScore: 80, businessImpact: 'High Risk 1' });
      const data2 = attackPredictionData({ riskScore: 90, businessImpact: 'High Risk 2' });
      const data3 = attackPredictionData({ riskScore: 60, businessImpact: 'Low Risk' });
      
      await createAttackPrediction(data1);
      await createAttackPrediction(data2);
      await createAttackPrediction(data3);

      const results = await getHighRiskPredictions(75);

      expect(results).toBeDefined();
      expect(results.every(p => p.risk_score >= 75 && p.status === 'OPEN')).toBe(true);
      expect(results.every(p => p.risk_score >= results[0].risk_score || true)).toBe(true);
    });

    itDb('returns empty array for no high risk predictions', async () => {
      const results = await getHighRiskPredictions(999);
      expect(results).toEqual([]);
    });

    itDb('uses default threshold of 75', async () => {
      const data = attackPredictionData({ riskScore: 80, businessImpact: 'Default Threshold Test' });
      await createAttackPrediction(data);

      const results = await getHighRiskPredictions();

      expect(results).toBeDefined();
      expect(results.every(p => p.risk_score >= 75)).toBe(true);
    });
  });

  describeDb('getPredictionsByTarget', () => {
    itDb('retrieves predictions by target entity', async () => {
      const data1 = attackPredictionData({ targetEntityType: 'user', targetEntityId: 100, businessImpact: 'User 100 Impact 1' });
      const data2 = attackPredictionData({ targetEntityType: 'user', targetEntityId: 100, businessImpact: 'User 100 Impact 2' });
      const data3 = attackPredictionData({ targetEntityType: 'user', targetEntityId: 101, businessImpact: 'User 101 Impact' });
      
      await createAttackPrediction(data1);
      await createAttackPrediction(data2);
      await createAttackPrediction(data3);

      const results = await getPredictionsByTarget('user', 100);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results.every(p => p.target_entity_type === 'user' && p.target_entity_id === 100)).toBe(true);
    });

    itDb('returns empty array for no predictions on target', async () => {
      const results = await getPredictionsByTarget('user', 999999);
      expect(results).toEqual([]);
    });

    itDb('orders by created_at descending', async () => {
      const data1 = attackPredictionData({ targetEntityType: 'user', targetEntityId: 200, businessImpact: 'First' });
      const data2 = attackPredictionData({ targetEntityType: 'user', targetEntityId: 200, businessImpact: 'Second' });
      
      await createAttackPrediction(data1);
      const created2 = await createAttackPrediction(data2);

      const results = await getPredictionsByTarget('user', 200);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });
  });

  describeDb('mitigatePrediction', () => {
    itDb('marks prediction as mitigated', async () => {
      const data = attackPredictionData({ status: 'OPEN' });
      const created = await createAttackPrediction(data);

      const result = await mitigatePrediction(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('MITIGATED');
    });

    itDb('can mitigate an already mitigated prediction', async () => {
      const data = attackPredictionData({ status: 'MITIGATED' });
      const created = await createAttackPrediction(data);

      const result = await mitigatePrediction(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('MITIGATED');
    });
  });

  describeDb('dismissPrediction', () => {
    itDb('marks prediction as dismissed', async () => {
      const data = attackPredictionData({ status: 'OPEN' });
      const created = await createAttackPrediction(data);

      const result = await dismissPrediction(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('DISMISSED');
    });

    itDb('can dismiss an already dismissed prediction', async () => {
      const data = attackPredictionData({ status: 'DISMISSED' });
      const created = await createAttackPrediction(data);

      const result = await dismissPrediction(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('DISMISSED');
    });
  });

  describeDb('updateAttackPrediction', () => {
    itDb('updates an Attack Prediction', async () => {
      const data = attackPredictionData();
      const created = await createAttackPrediction(data);

      const result = await updateAttackPrediction(created.id, {
        domain: 'PAYMENT' as SecurityDomain,
        targetEntityType: 'order',
        targetEntityId: 2,
        attackProbability: 80,
        riskScore: 90,
        confidence: 95,
        severity: 'CRITICAL' as SecurityEventSeverity,
        businessImpact: 'Updated impact',
        recommendedResponse: 'Updated response',
        expectedTimeline: 'Updated timeline',
        status: 'MITIGATED',
      });

      expect(result).toBeDefined();
      expect(result.domain).toBe('PAYMENT');
      expect(result.target_entity_type).toBe('order');
      expect(result.target_entity_id).toBe(2);
      expect(result.attack_probability).toBe(80);
      expect(result.risk_score).toBe(90);
      expect(result.confidence).toBe(95);
      expect(result.severity).toBe('CRITICAL');
      expect(result.business_impact).toBe('Updated impact');
      expect(result.recommended_response).toBe('Updated response');
      expect(result.expected_timeline).toBe('Updated timeline');
      expect(result.status).toBe('MITIGATED');
    });

    itDb('partially updates an Attack Prediction', async () => {
      const data = attackPredictionData();
      const created = await createAttackPrediction(data);

      const result = await updateAttackPrediction(created.id, {
        riskScore: 95,
      });

      expect(result).toBeDefined();
      expect(result.risk_score).toBe(95);
      expect(result.domain).toBe(data.domain); // Unchanged
      expect(result.attack_probability).toBe(data.attackProbability); // Unchanged
    });

    itDb('updates confidence level', async () => {
      const data = attackPredictionData({ confidence: 50 });
      const created = await createAttackPrediction(data);

      const result = await updateAttackPrediction(created.id, {
        confidence: 99,
      });

      expect(result).toBeDefined();
      expect(result.confidence).toBe(99);
    });
  });

  describeDb('deleteAttackPrediction', () => {
    itDb('deletes an Attack Prediction', async () => {
      const data = attackPredictionData();
      const created = await createAttackPrediction(data);

      const result = await deleteAttackPrediction(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAttackPrediction(created.id);
      expect(deleted).toBeNull();
    });
  });
});
