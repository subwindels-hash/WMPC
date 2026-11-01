#!/usr/bin/env node
// ============================================================
// WMPC flight supplier verification probe
//
//   npm run flights:verify                      # every ENABLED supplier
//   npm run flights:verify -- --all             # every supplier with credentials
//   npm run flights:verify -- --supplier=DUFFEL
//   npm run flights:verify -- --supplier=DUFFEL --verify   # persist coverage
//
// Without --verify this script is READ-ONLY: it calls each supplier's health
// endpoint and proves the target airlines can be searched. With --verify it
// also runs the coverage probe that is allowed to flip supplier↔airline rows
// to VERIFIED — the only mechanism that can do so. Nothing here can enable a
// supplier or a live environment on its own.
// ============================================================

import 'dotenv/config';
import {
  buildSupplierContext,
  listSuppliers,
  probeSupplierCoverage,
  testSupplierConnection,
} from '../src/services/flights/supplier.service.js';
import { TARGET_AIRLINES, getAdapter } from '../src/services/flights/providers/index.js';
import type { FlightSearchQuery } from '../src/services/flights/types.js';

interface ArgSet {
  all: boolean;
  supplier?: string;
  verify: boolean;
  json: boolean;
}

function parseArgs(argv: string[]): ArgSet {
  const set: ArgSet = { all: false, verify: false, json: false };
  for (const arg of argv) {
    if (arg === '--all') set.all = true;
    else if (arg === '--verify') set.verify = true;
    else if (arg === '--json') set.json = true;
    else if (arg.startsWith('--supplier=')) set.supplier = arg.split('=')[1]?.toUpperCase();
  }
  return set;
}

function tomorrowPlus(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function dateFor(airline: { category: 'DOMESTIC' | 'INTERNATIONAL' }): string {
  return tomorrowPlus(airline.category === 'DOMESTIC' ? 21 : 45);
}

interface AirlineProbe {
  airline: string;
  name: string;
  category: 'DOMESTIC' | 'INTERNATIONAL';
  routes: Array<[string, string]>;
  offers: number;
  error?: string;
}

function searchQuery(origin: string, destination: string, date: string, airline: string): FlightSearchQuery {
  return {
    tripType: 'ONE_WAY',
    slices: [{ origin, destination, date }],
    cabin: 'ECONOMY',
    adults: 1,
    children: 0,
    infants: 0,
    currency: 'NGN',
    airlineCode: airline,
  };
}

async function probeAirline(
  supplierCode: string,
  code: string,
  name: string,
  category: 'DOMESTIC' | 'INTERNATIONAL',
  routes: Array<[string, string]>,
) {
  const adapter = getAdapter(supplierCode);
  const ctx = await buildSupplierContext(supplierCode);
  const result: AirlineProbe = { airline: code, name, category, routes, offers: 0 };
  try {
    for (const [origin, destination] of routes) {
      const offers = await adapter.search(ctx, searchQuery(origin, destination, dateFor({ category }), code));
      result.offers += offers.filter((offer) => offer.validatingAirlines.includes(code)).length;
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  return result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const suppliers = await listSuppliers();
  const candidates = suppliers.filter((supplier) => {
    if (args.supplier) return supplier.code === args.supplier;
    if (supplier.code === 'SANDBOX') return false;
    if (args.all) return true;
    return supplier.isEnabled;
  });

  if (candidates.length === 0) {
    console.error('No flight supplier matches. Add credentials in Admin → Flights → Suppliers first.');
    process.exit(1);
  }

  const report: Array<Record<string, unknown>> = [];
  let failures = 0;

  for (const supplier of candidates) {
    const row: Record<string, unknown> = {
      supplier: supplier.code,
      name: supplier.name,
      environment: supplier.environment,
      enabled: supplier.isEnabled,
      credentialsConfigured: supplier.credentialsConfigured,
    };
    if (!supplier.credentialsConfigured) {
      row.skipped = 'no stored credentials';
      report.push(row);
      continue;
    }

    const health = await testSupplierConnection(null, supplier.code);
    row.health = health;
    if (!health.ok) failures += 1;

    const domesticRoutes: Array<[string, string]> = [['LOS', 'ABV']];
    const internationalRoutes: Record<string, Array<[string, string]>> = {
      EK: [['LOS', 'DXB']],
      QR: [['LOS', 'DOH']],
      TK: [['LOS', 'IST']],
      ET: [['LOS', 'ADD']],
    };
    const probes: AirlineProbe[] = [];
    for (const target of TARGET_AIRLINES) {
      if (target.domestic) {
        probes.push(await probeAirline(supplier.code, target.code, target.name, 'DOMESTIC', domesticRoutes));
      } else {
        probes.push(await probeAirline(
          supplier.code,
          target.code,
          target.name,
          'INTERNATIONAL',
          internationalRoutes[target.code] ?? [['LOS', 'LHR']],
        ));
      }
    }
    row.airlines = probes;
    const covered = probes.filter((probe) => probe.offers > 0).map((probe) => probe.airline);
    row.coveredAirlines = covered;
    row.missingAirlines = TARGET_AIRLINES.filter((target) => !covered.includes(target.code)).map((target) => target.code);
    if (covered.length === 0) failures += 1;

    if (args.verify) {
      try {
        row.coverage = await probeSupplierCoverage(null, supplier.code, {
          airlineCodes: TARGET_AIRLINES.map((target) => target.code),
          departureDate: dateFor({ category: 'DOMESTIC' }),
        });
      } catch (error) {
        row.coverageError = error instanceof Error ? error.message : String(error);
      }
    }
    report.push(row);
  }

  if (args.json) {
    console.log(JSON.stringify({ generatedAt: new Date().toISOString(), report }, null, 2));
  } else {
    console.log(`Flight supplier verification — ${new Date().toISOString()}`);
    console.log('='.repeat(72));
    for (const row of report) {
      console.log(`\n${row.supplier} (${row.name}) — env=${row.environment} enabled=${row.enabled}`);
      if (row.skipped) console.log(`  skipped: ${row.skipped}`);
      if (row.health) {
        const health = row.health as { ok: boolean; latencyMs: number; detail?: string };
        console.log(`  health: ${health.ok ? 'OK' : 'FAILED'} (${health.latencyMs}ms)${health.detail ? ` — ${health.detail}` : ''}`);
      }
      for (const probe of (row.airlines as AirlineProbe[] | undefined) ?? []) {
        console.log(
          `  ${probe.airline.padEnd(3)} ${probe.name.padEnd(26)} ${probe.error ? `ERROR ${probe.error}` : `${probe.offers} offer(s)`}`,
        );
      }
      if (row.coverageError) console.log(`  coverage probe error: ${row.coverageError}`);
    }
    console.log('\n' + '='.repeat(72));
    console.log('Reminder: only a probe with --verify can mark coverage VERIFIED, and only a successful live');
    console.log('book+issue round trip in the supplier portal proves ticketing. Search coverage is not ticketing.');
  }

  process.exit(failures > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error('flights:verify failed:', error);
  process.exit(1);
});
