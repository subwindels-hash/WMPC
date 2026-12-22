import type { ReactNode } from 'react';

// Lightweight line icons: no dependency on platform emoji fonts.
const paths: Record<string, ReactNode> = {
  AIRTIME: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M10 5h4M11 19h2" /></>,
  DATA: <><path d="M4 20v-4M9 20v-8M14 20V8M19 20V3" /></>,
  ELECTRICITY: <path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z" />,
  CABLE_TV: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="m8 2 4 5 4-5M8 23h8" /></>,
  WATER: <path d="M12 2C9 7 5 10 5 15a7 7 0 0 0 14 0c0-5-4-8-7-13ZM9 16c0 2 1 3 3 3" />,
  GAS: <path d="M13 2c2 6-3 7-1 11 2-1 3-3 3-5 5 5 6 14-3 14S1 13 7 7c-1 4 1 5 2 6 3-3 0-7 4-11Z" />,
  INTERNET: <><circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4" ry="10" /><path d="M2 12h20" /></>,
  EDUCATION: <><path d="m2 8 10-5 10 5-10 5L2 8ZM6 10v7c4 3 8 3 12 0v-7M22 8v8" /></>,
  SMM: <><path d="m3 9 15-5v16L3 15V9ZM3 9H1v6h2M6 16l2 6h4l-2-5M21 8l2-1M21 16l2 1" /></>,
  BULK_SMS: <><path d="M3 3h15v11H8l-5 4V3ZM8 18h8l5 4V8M7 7h7M7 10h5" /></>,
  FLIGHT: <path d="m21 3-7 7-9-3-2 2 8 5-4 4-3-1-2 2 5 3 3-5 4-4 5 8 2-2-3-9 3-7Z" />,
  NIN_BVN: <><rect x="2" y="4" width="20" height="16" rx="2" /><circle cx="8" cy="10" r="2" /><path d="M5 16a3 3 0 0 1 6 0M14 9h5M14 13h5M14 17h3" /></>,
  CAC: <><path d="M4 22V5h10v17M14 10h6v12M2 22h20M7 8h4M7 12h4M7 16h4M8 22v-3h3v3M17 13h1M17 17h1" /></>,
  TRADEMARK: <><circle cx="12" cy="12" r="10" /><path d="M5 8h6M8 8v8M13 16V8l3 4 3-4v8" /></>,
  VTU: <><rect x="3" y="2" width="10" height="20" rx="2" /><path d="M6 5h4M7 19h2M18 7v8M14 11h8" /></>,
  VIRTUAL_NUMBER: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M9 6h6M9 10h1M14 10h1M9 14h1M14 14h1M9 18h6" /></>,
  VOIP: <><path d="M3 14v-3a9 9 0 0 1 18 0v3M3 13H1v7h5v-7H3ZM21 13h2v7h-5v-7h3ZM18 20c0 2-3 3-6 3" /></>,
  SMS: <><path d="M3 4h18v13H9l-6 5V4Z" /><path d="M7 9h10M7 13h7" /></>,
  WHATSAPP: <><path d="M3 21 4 16a9 9 0 1 1 4 4l-5 1Z" /><path d="M8 7c0 5 4 9 9 9l1-3-3-1-1 2-4-4 2-1-1-3-3 1Z" /></>,
  EMAIL: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m2 5 10 8L22 5" /></>,
  OTP: <><path d="m12 2-8 3v6c0 5 4 9 8 11 4-2 8-6 8-11V5l-8-3Z" /><rect x="8" y="10" width="8" height="6" rx="1" /><path d="M10 10V8a2 2 0 0 1 4 0v2" /></>,
  ESIM: <><path d="M5 2h9l5 5v15H5V2Z" /><rect x="8" y="10" width="8" height="8" rx="1" /><path d="M8 14h8M12 10v8" /></>,
  BANK_WITHDRAWAL: <><path d="m2 7 10-5 10 5H2ZM3 21h18M5 10v8M10 10v8M15 10v8M20 10v8" /></>,
  USAGE_MONITORING: <><path d="M3 3v18h19M7 17v-5h3v5M13 17V8h3v9M19 17V4h3v13" /></>,
  GOVERNMENT_SERVICES: <><path d="M3 21h18M5 21v-9M9.5 21v-9M14.5 21v-9M19 21v-9M12 3l9 4H3l9-4ZM3 12h18" /></>,
};

export default function OtherServiceIcon({ type }: { type: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 text-emerald-800">{paths[type]}</svg>;
}
