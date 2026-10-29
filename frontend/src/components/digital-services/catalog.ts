// Discovery only: these entries are not supplier products or evidence of availability.
type Service = readonly [string, string, string, string];
export const groups: readonly { title: string; items: readonly Service[] }[] = [
  { title: 'Travel and connectivity', items: [
    ['flights', 'Flights', '✈️', 'Search and book flights when an approved flight supplier is connected.'],
    ['airtime', 'Airtime', '📱', 'Mobile airtime top-ups.'], ['data', 'Mobile data', '📶', 'Mobile data plans.'],
    ['internet', 'Internet and broadband', '🌐', 'Internet and broadband bill payments.'], ['esim', 'eSIM', '🌍', 'Digital SIM plans.'],
    ['virtual-numbers', 'Virtual numbers', '☎️', 'Number rental and provisioning.'], ['voip', 'VoIP calls', '🎧', 'Internet calling services.'],
  ] },
  { title: 'Bills and education', items: [
    ['electricity', 'Electricity', '⚡', 'Electricity bills and prepaid meters.'], ['water', 'Water', '💧', 'Water bill payments.'],
    ['gas', 'Gas', '🔥', 'Gas bill payments.'], ['cable-tv', 'Cable TV', '📺', 'Television subscriptions.'],
    ['school-fees', 'School fees', '🎓', 'Supported institution payments.'], ['vtu', 'VTU top-up', '📲', 'Virtual top-up services.'],
  ] },
  { title: 'Business and identity services', items: [
    ['identity', 'NIN/BVN verification', '🪪', 'Consent-based identity verification.'], ['cac', 'CAC business registration', '🏢', 'Business registration assistance.'],
    ['trademark', 'Trademark registration', '™️', 'Trademark application assistance.'],
  ] },
  { title: 'Communication and marketing', items: [
    ['social-media', 'Social media services', '📣', 'Permitted social media services.'], ['bulk-sms', 'Bulk SMS', '💬', 'Campaign messaging.'],
    ['sms', 'SMS', '✉️', 'Text messaging.'], ['whatsapp', 'WhatsApp', '🟢', 'Business messaging with consent and approved templates.'],
    ['email', 'Email', '📧', 'Transactional email.'], ['otp', 'OTP', '🔐', 'Verification messaging.'],
  ] },
];
export const findService = (slug: string) => groups.flatMap(group => group.items).find(item => item[0] === slug);
