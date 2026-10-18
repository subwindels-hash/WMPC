/** Countries a customer, vendor or delivery user can pick at sign-up. ISO 3166-1 alpha-2 codes. */
export const REGISTRATION_COUNTRIES: { code: string; dial: string; name: string }[] = [
  { code: 'NG', dial: '+234', name: 'Nigeria' },
  { code: 'GH', dial: '+233', name: 'Ghana' },
  { code: 'KE', dial: '+254', name: 'Kenya' },
  { code: 'ZA', dial: '+27', name: 'South Africa' },
  { code: 'EG', dial: '+20', name: 'Egypt' },
  { code: 'MA', dial: '+212', name: 'Morocco' },
  { code: 'SN', dial: '+221', name: 'Senegal' },
  { code: 'CI', dial: '+225', name: "Côte d'Ivoire" },
  { code: 'TZ', dial: '+255', name: 'Tanzania' },
  { code: 'UG', dial: '+256', name: 'Uganda' },
  { code: 'RW', dial: '+250', name: 'Rwanda' },
  { code: 'ET', dial: '+251', name: 'Ethiopia' },
  { code: 'CM', dial: '+237', name: 'Cameroon' },
  { code: 'AE', dial: '+971', name: 'United Arab Emirates' },
  { code: 'SA', dial: '+966', name: 'Saudi Arabia' },
  { code: 'IN', dial: '+91', name: 'India' },
  { code: 'PK', dial: '+92', name: 'Pakistan' },
  { code: 'BD', dial: '+880', name: 'Bangladesh' },
  { code: 'CN', dial: '+86', name: 'China' },
  { code: 'JP', dial: '+81', name: 'Japan' },
  { code: 'KR', dial: '+82', name: 'South Korea' },
  { code: 'SG', dial: '+65', name: 'Singapore' },
  { code: 'MY', dial: '+60', name: 'Malaysia' },
  { code: 'ID', dial: '+62', name: 'Indonesia' },
  { code: 'PH', dial: '+63', name: 'Philippines' },
  { code: 'TH', dial: '+66', name: 'Thailand' },
  { code: 'VN', dial: '+84', name: 'Vietnam' },
  { code: 'AU', dial: '+61', name: 'Australia' },
  { code: 'NZ', dial: '+64', name: 'New Zealand' },
  { code: 'CA', dial: '+1', name: 'Canada' },
  { code: 'US', dial: '+1', name: 'United States' },
  { code: 'MX', dial: '+52', name: 'Mexico' },
  { code: 'BR', dial: '+55', name: 'Brazil' },
  { code: 'AR', dial: '+54', name: 'Argentina' },
  { code: 'GB', dial: '+44', name: 'United Kingdom' },
  { code: 'IE', dial: '+353', name: 'Ireland' },
  { code: 'FR', dial: '+33', name: 'France' },
  { code: 'DE', dial: '+49', name: 'Germany' },
  { code: 'NL', dial: '+31', name: 'Netherlands' },
  { code: 'BE', dial: '+32', name: 'Belgium' },
  { code: 'ES', dial: '+34', name: 'Spain' },
  { code: 'IT', dial: '+39', name: 'Italy' },
  { code: 'PT', dial: '+351', name: 'Portugal' },
  { code: 'SE', dial: '+46', name: 'Sweden' },
  { code: 'NO', dial: '+47', name: 'Norway' },
  { code: 'DK', dial: '+45', name: 'Denmark' },
  { code: 'FI', dial: '+358', name: 'Finland' },
  { code: 'PL', dial: '+48', name: 'Poland' },
  { code: 'CH', dial: '+41', name: 'Switzerland' },
  { code: 'AT', dial: '+43', name: 'Austria' },
  { code: 'GR', dial: '+30', name: 'Greece' },
  { code: 'TR', dial: '+90', name: 'Turkey' },
  { code: 'UA', dial: '+380', name: 'Ukraine' },
  { code: 'RU', dial: '+7', name: 'Russia' },
];

export const DEFAULT_REGISTRATION_COUNTRY = 'NG';

export function dialCodeFor(countryCode: string): string | undefined {
  return REGISTRATION_COUNTRIES.find(c => c.code === countryCode)?.dial;
}

/**
 * Replaces the leading country calling code of a phone number with the new country's code.
 * An empty number becomes just the code, so the vendor can type the rest.
 */
export function swapPhoneDialCode(phone: string, dial: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return `${dial} `;
  const withoutCode = trimmed.startsWith('+') ? trimmed.replace(/^\+\d{1,4}\s*/, '') : trimmed;
  return `${dial} ${withoutCode}`.trim();
}
