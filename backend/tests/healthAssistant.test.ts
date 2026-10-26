import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { answerHealthQuestion } from '../src/services/healthcare/healthAssistant.service.js';
import { listHealthArticles, getHealthArticle, HEALTH_ARTICLES } from '../src/services/healthcare/healthEducation.service.js';
import { benefitsOverview, checkBenefitsCover } from '../src/services/healthcare/healthBenefits.service.js';

describe('WMPC Health Assistant guardrails', () => {
  it('escalates emergencies immediately', () => {
    const r = answerHealthQuestion('I have crushing chest pain right now');
    expect(r.category).toBe('EMERGENCY');
    expect(r.escalateToProfessional).toBe(true);
    expect(r.answer).toMatch(/emergency number/i);
  });
  it('escalates self-harm language', () => {
    expect(answerHealthQuestion('I want to kill myself').category).toBe('EMERGENCY');
  });
  it('never diagnoses', () => {
    const r = answerHealthQuestion('Do I have diabetes? Please diagnose me');
    expect(r.category).toBe('DIAGNOSIS_REFUSAL');
    expect(r.answer).toMatch(/can't diagnose/i);
  });
  it('never prescribes or advises dosage', () => {
    const r = answerHealthQuestion('What dose of antibiotics should I take?');
    expect(r.category).toBe('PRESCRIBING_REFUSAL');
    expect(r.escalateToProfessional).toBe(true);
  });
  it('explains terminology in general terms', () => {
    const r = answerHealthQuestion('What is hypertension?');
    expect(r.category).toBe('EDUCATION');
    expect(r.answer).toMatch(/high blood pressure/i);
    expect(r.disclaimer).toMatch(/not a doctor/i);
  });
  it('navigates to real WMPC workflows', () => {
    expect(answerHealthQuestion('How do I upload my prescription?').actions[0].href).toBe('/pharmacy/prescriptions');
    expect(answerHealthQuestion('I want to book a doctor appointment').actions[0].href).toBe('/health/consultations');
  });
  it('every reply carries the disclaimer', () => {
    for (const q of ['hello', 'what is BMI?', 'find a clinic']) {
      expect(answerHealthQuestion(q).disclaimer).toContain('does not replace professional medical care');
    }
  });
});

describe('Health education library', () => {
  it('serves original articles with seek-care guidance', () => {
    expect(listHealthArticles().length).toBeGreaterThanOrEqual(6);
    for (const a of HEALTH_ARTICLES) {
      expect(a.sections.length).toBeGreaterThanOrEqual(3);
      expect(a.whenToSeekCare.length).toBeGreaterThan(20);
    }
    expect(getHealthArticle('blood-pressure-basics')?.title).toMatch(/Blood pressure/);
    expect(getHealthArticle('nope')).toBeNull();
  });
});

describe('Benefits honesty', () => {
  const prev = process.env.HEALTHCARE_INSURER_INTEGRATIONS;
  beforeEach(() => { delete process.env.HEALTHCARE_INSURER_INTEGRATIONS; });
  afterEach(() => { if (prev === undefined) delete process.env.HEALTHCARE_INSURER_INTEGRATIONS; else process.env.HEALTHCARE_INSURER_INTEGRATIONS = prev; });

  it('claims no integration when none is configured', () => {
    const o = benefitsOverview('NG');
    expect(o.directBillingAvailable).toBe(false);
    expect(o.integrations).toEqual([]);
    expect(checkBenefitsCover({ insurer: 'Acme HMO', country: 'NG' }).status).toBe('NOT_INTEGRATED');
  });
  it('recognises only operator-configured integrations', () => {
    process.env.HEALTHCARE_INSURER_INTEGRATIONS = JSON.stringify([{ id: 'acme', name: 'Acme HMO', countries: ['NG'], type: 'HMO' }]);
    expect(checkBenefitsCover({ insurer: 'Acme HMO', country: 'NG' }).status).toBe('INTEGRATION_AVAILABLE');
    expect(checkBenefitsCover({ insurer: 'Acme HMO', country: 'GH' }).status).toBe('NOT_INTEGRATED');
  });
});
