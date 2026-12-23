#!/usr/bin/env node
/**
 * Government Services catalogue — DEVELOPMENT FIXTURES ONLY (issue #225, Slice 1).
 *
 * Inserts a small, explicitly-labelled fixture catalogue so the directory UI
 * can be exercised before any provider (Remita sandbox) catalogue exists.
 * Every row ships source='DEV_FIXTURE' + status='UNAVAILABLE': fixtures are
 * never purchasable, never presented as live services, and carry no real
 * charges (amounts stay null — "as assessed").
 *
 * Idempotent: upserts agencies/services by (provider, provider_code) and
 * replaces each fixture service's fields. Safe to re-run. Manual use only —
 * deliberately NOT wired into db:seed or any boot path.
 *
 * Usage (against a local development database; DATABASE_URL must be set,
 * e.g. from backend/.env.local):
 *   node scripts/seed-government-catalogue-dev.mjs
 */
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const AGENCIES = [
  {
    provider_code: 'DEV-FIRS',
    name: 'Federal Inland Revenue Service',
    level: 'FEDERAL',
    state_code: null,
    lga_code: null,
  },
  {
    provider_code: 'DEV-NIS',
    name: 'Nigeria Immigration Service',
    level: 'FEDERAL',
    state_code: null,
    lga_code: null,
  },
  {
    provider_code: 'DEV-LIRS-LAGOS',
    name: 'Lagos State Internal Revenue Service',
    level: 'STATE',
    state_code: 'LAGOS',
    lga_code: null,
  },
  {
    provider_code: 'DEV-FCTA',
    name: 'Federal Capital Territory Administration',
    level: 'FCT',
    state_code: null,
    lga_code: null,
  },
  {
    provider_code: 'DEV-IKEJA-LG',
    name: 'Ikeja Local Government',
    level: 'LOCAL',
    state_code: 'LAGOS',
    lga_code: 'IKEJA',
  },
];

const SERVICES = [
  {
    agency_code: 'DEV-FIRS',
    provider_service_code: 'DEV-FIRS-TCC',
    name: 'Tax clearance certificate processing (development fixture)',
    description:
      'Development fixture illustrating a federal tax service. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'taxpayer_name', label: 'Taxpayer name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'tax_id', label: 'Tax identification number', field_type: 'TEXT', required: true, sort_order: 2, help_text: 'As shown on your tax documents.' },
      { field_key: 'assessment_number', label: 'Assessment number', field_type: 'TEXT', required: false, sort_order: 3 },
    ],
  },
  {
    agency_code: 'DEV-FIRS',
    provider_service_code: 'DEV-FIRS-ANNUAL-RETURNS',
    name: 'Company annual returns filing (development fixture)',
    description:
      'Development fixture illustrating a federal filing service. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'company_name', label: 'Company name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'rc_number', label: 'RC number', field_type: 'TEXT', required: true, sort_order: 2 },
    ],
  },
  {
    agency_code: 'DEV-NIS',
    provider_service_code: 'DEV-NIS-PASSPORT',
    name: 'International passport application fee (development fixture)',
    description:
      'Development fixture illustrating an immigration-related federal fee. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'applicant_name', label: 'Applicant name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'phone_number', label: 'Phone number', field_type: 'PHONE', required: true, sort_order: 2 },
      { field_key: 'email_address', label: 'Email address', field_type: 'EMAIL', required: true, sort_order: 3 },
    ],
  },
  {
    agency_code: 'DEV-LIRS-LAGOS',
    provider_service_code: 'DEV-LIRS-PAYE',
    name: 'PAYE tax payment (development fixture)',
    description:
      'Development fixture illustrating a state tax service. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'taxpayer_name', label: 'Taxpayer name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'taxpayer_id', label: 'Taxpayer ID', field_type: 'TEXT', required: true, sort_order: 2 },
      { field_key: 'assessment_year', label: 'Assessment year', field_type: 'NUMBER', required: false, sort_order: 3 },
    ],
  },
  {
    agency_code: 'DEV-LIRS-LAGOS',
    provider_service_code: 'DEV-LIRS-PREMISES',
    name: 'Business premises levy (development fixture)',
    description:
      'Development fixture illustrating a state levy. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'business_name', label: 'Business name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'premises_address', label: 'Premises address', field_type: 'TEXT', required: true, sort_order: 2 },
    ],
  },
  {
    agency_code: 'DEV-FCTA',
    provider_service_code: 'DEV-FCTA-GROUND-RENT',
    name: 'FCT ground rent (development fixture)',
    description:
      'Development fixture illustrating an FCT collection. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'property_owner_name', label: 'Property owner name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'plot_number', label: 'Plot number', field_type: 'TEXT', required: true, sort_order: 2 },
    ],
  },
  {
    agency_code: 'DEV-IKEJA-LG',
    provider_service_code: 'DEV-IKEJA-LICENCE',
    name: 'Local government trading licence (development fixture)',
    description:
      'Development fixture illustrating a local government service. Not a live service — no payment can be made against this record.',
    fields: [
      { field_key: 'business_name', label: 'Business name', field_type: 'TEXT', required: true, sort_order: 1 },
      { field_key: 'business_address', label: 'Business address', field_type: 'TEXT', required: true, sort_order: 2 },
    ],
  },
];

try {
  await client.query('BEGIN');
  const agencyIds = new Map();
  for (const agency of AGENCIES) {
    const { rows } = await client.query(
      `INSERT INTO government_agencies
         (provider, provider_code, name, level, state_code, lga_code, status, source)
       VALUES ('REMITA', $1, $2, $3, $4, $5, 'UNAVAILABLE', 'DEV_FIXTURE')
       ON CONFLICT (provider, provider_code) DO UPDATE SET
         name = EXCLUDED.name, level = EXCLUDED.level,
         state_code = EXCLUDED.state_code, lga_code = EXCLUDED.lga_code,
         status = 'UNAVAILABLE', source = 'DEV_FIXTURE', updated_at = CURRENT_TIMESTAMP
       RETURNING id`,
      [agency.provider_code, agency.name, agency.level, agency.state_code, agency.lga_code],
    );
    agencyIds.set(agency.provider_code, rows[0].id);
  }

  for (const service of SERVICES) {
    const { rows } = await client.query(
      `INSERT INTO government_services
         (agency_id, provider, provider_service_code, name, description, status, source)
       VALUES ($1, 'REMITA', $2, $3, $4, 'UNAVAILABLE', 'DEV_FIXTURE')
       ON CONFLICT (provider, provider_service_code) DO UPDATE SET
         agency_id = EXCLUDED.agency_id, name = EXCLUDED.name,
         description = EXCLUDED.description, status = 'UNAVAILABLE',
         source = 'DEV_FIXTURE', updated_at = CURRENT_TIMESTAMP
       RETURNING id`,
      [agencyIds.get(service.agency_code), service.provider_service_code, service.name, service.description],
    );
    const serviceId = rows[0].id;
    await client.query('DELETE FROM government_service_fields WHERE service_id = $1', [serviceId]);
    for (const field of service.fields) {
      await client.query(
        `INSERT INTO government_service_fields
           (service_id, field_key, label, field_type, required, help_text, options, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          serviceId,
          field.field_key,
          field.label,
          field.field_type,
          field.required,
          field.help_text ?? null,
          field.options ? JSON.stringify(field.options) : null,
          field.sort_order,
        ],
      );
    }
  }

  await client.query('COMMIT');
  console.log(
    `[gov-catalogue-dev] seeded ${AGENCIES.length} fixture agencies, ${SERVICES.length} fixture services (all UNAVAILABLE, source=DEV_FIXTURE)`,
  );
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('[gov-catalogue-dev] failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
