import { NextRequest, NextResponse } from 'next/server';
import { getMarketProfile } from '@/lib/marketLocalization';

// Only enable a header when a trusted ingress strips client-supplied copies
// and sets it itself. Never use this signal for security or commerce decisions.
export function GET(request: NextRequest) {
  const configured = process.env.WMPC_GEO_COUNTRY_HEADER?.toLowerCase();
  const allowed = ['cf-ipcountry', 'x-vercel-ip-country'];
  const candidate = configured && allowed.includes(configured) ? request.headers.get(configured)?.trim().toUpperCase() : null;
  const country = candidate && /^[A-Z]{2}$/.test(candidate) && getMarketProfile(candidate) ? candidate : null;
  return NextResponse.json({ country }, { headers: { 'Cache-Control': 'private, no-store, max-age=0', 'Vary': 'Cookie' } });
}
