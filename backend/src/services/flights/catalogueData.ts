// ============================================================
// Flight catalogue bootstrap data
//
// The migration seeds the authoritative catalogue. This module is
// the bootstrap fallback used by `ensureFlightCatalogue()` when an
// environment has the tables but no rows (fresh test DB restored
// without seeds, air-gapped install, etc.). Keep it a subset of the
// migration seed, never a competing source of truth.
// ============================================================

export interface BootstrapAirport {
  code: string;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  domestic: boolean;
}

const NG = 'Africa/Lagos';

export const BOOTSTRAP_AIRPORTS: BootstrapAirport[] = [
  { code: 'LOS', name: 'Murtala Muhammed International Airport', city: 'Lagos', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'ABV', name: 'Nnamdi Azikiwe International Airport', city: 'Abuja', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'PHC', name: 'Port Harcourt International Airport', city: 'Port Harcourt', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'KAN', name: 'Mallam Aminu Kano International Airport', city: 'Kano', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'ENU', name: 'Akanu Ibiam International Airport', city: 'Enugu', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'IBA', name: 'Ibadan Airport', city: 'Ibadan', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'BNI', name: 'Benin Airport', city: 'Benin City', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'CBQ', name: 'Margaret Ekpo International Airport', city: 'Calabar', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'QRW', name: 'Warri Airport', city: 'Warri', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'SKO', name: 'Sadiq Abubakar III International Airport', city: 'Sokoto', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'KAD', name: 'Kaduna International Airport', city: 'Kaduna', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'JOS', name: 'Yakubu Gowon Airport', city: 'Jos', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'ILR', name: 'Ilorin International Airport', city: 'Ilorin', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'MXJ', name: 'Minna Airport', city: 'Minna', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'YOL', name: 'Yola Airport', city: 'Yola', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'MIU', name: 'Maiduguri International Airport', city: 'Maiduguri', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'KAT', name: 'Katsina Airport', city: 'Katsina', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'AKR', name: 'Akure Airport', city: 'Akure', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'ABB', name: 'Asaba International Airport', city: 'Asaba', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'OWE', name: 'Sam Mbakwe International Cargo Airport', city: 'Owerri', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'QUO', name: 'Akwa Ibom International Airport', city: 'Uyo', countryCode: 'NG', timezone: NG, domestic: true },
  { code: 'DXB', name: 'Dubai International Airport', city: 'Dubai', countryCode: 'AE', timezone: 'Asia/Dubai', domestic: false },
  { code: 'DOH', name: 'Hamad International Airport', city: 'Doha', countryCode: 'QA', timezone: 'Asia/Qatar', domestic: false },
  { code: 'IST', name: 'Istanbul Airport', city: 'Istanbul', countryCode: 'TR', timezone: 'Europe/Istanbul', domestic: false },
  { code: 'ADD', name: 'Bole International Airport', city: 'Addis Ababa', countryCode: 'ET', timezone: 'Africa/Addis_Ababa', domestic: false },
  { code: 'LHR', name: 'Heathrow Airport', city: 'London', countryCode: 'GB', timezone: 'Europe/London', domestic: false },
  { code: 'LGW', name: 'Gatwick Airport', city: 'London', countryCode: 'GB', timezone: 'Europe/London', domestic: false },
  { code: 'JFK', name: 'John F. Kennedy International Airport', city: 'New York', countryCode: 'US', timezone: 'America/New_York', domestic: false },
  { code: 'CDG', name: 'Charles de Gaulle Airport', city: 'Paris', countryCode: 'FR', timezone: 'Europe/Paris', domestic: false },
  { code: 'AMS', name: 'Schiphol Airport', city: 'Amsterdam', countryCode: 'NL', timezone: 'Europe/Amsterdam', domestic: false },
  { code: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', countryCode: 'DE', timezone: 'Europe/Berlin', domestic: false },
  { code: 'JNB', name: 'O.R. Tambo International Airport', city: 'Johannesburg', countryCode: 'ZA', timezone: 'Africa/Johannesburg', domestic: false },
  { code: 'CPT', name: 'Cape Town International Airport', city: 'Cape Town', countryCode: 'ZA', timezone: 'Africa/Johannesburg', domestic: false },
  { code: 'ACC', name: 'Kotoka International Airport', city: 'Accra', countryCode: 'GH', timezone: 'Africa/Accra', domestic: false },
  { code: 'NBO', name: 'Jomo Kenyatta International Airport', city: 'Nairobi', countryCode: 'KE', timezone: 'Africa/Nairobi', domestic: false },
  { code: 'CAI', name: 'Cairo International Airport', city: 'Cairo', countryCode: 'EG', timezone: 'Africa/Cairo', domestic: false },
  { code: 'RUH', name: 'King Khalid International Airport', city: 'Riyadh', countryCode: 'SA', timezone: 'Asia/Riyadh', domestic: false },
  { code: 'JED', name: 'King Abdulaziz International Airport', city: 'Jeddah', countryCode: 'SA', timezone: 'Asia/Riyadh', domestic: false },
  { code: 'AUH', name: 'Zayed International Airport', city: 'Abu Dhabi', countryCode: 'AE', timezone: 'Asia/Dubai', domestic: false },
  { code: 'DEL', name: 'Indira Gandhi International Airport', city: 'Delhi', countryCode: 'IN', timezone: 'Asia/Kolkata', domestic: false },
  { code: 'BOM', name: 'Chhatrapati Shivaji Maharaj International Airport', city: 'Mumbai', countryCode: 'IN', timezone: 'Asia/Kolkata', domestic: false },
  { code: 'CAN', name: 'Guangzhou Baiyun International Airport', city: 'Guangzhou', countryCode: 'CN', timezone: 'Asia/Shanghai', domestic: false },
  { code: 'SIN', name: 'Changi Airport', city: 'Singapore', countryCode: 'SG', timezone: 'Asia/Singapore', domestic: false },
  { code: 'YYZ', name: 'Toronto Pearson International Airport', city: 'Toronto', countryCode: 'CA', timezone: 'America/Toronto', domestic: false },
  { code: 'MAD', name: 'Adolfo Suárez Madrid–Barajas Airport', city: 'Madrid', countryCode: 'ES', timezone: 'Europe/Madrid', domestic: false },
  { code: 'FCO', name: 'Leonardo da Vinci–Fiumicino Airport', city: 'Rome', countryCode: 'IT', timezone: 'Europe/Rome', domestic: false },
];

export const NIGERIAN_DOMESTIC_AIRPORTS = new Set(
  BOOTSTRAP_AIRPORTS.filter((airport) => airport.domestic).map((airport) => airport.code),
);

export const AIRLINE_PROFILE_BOOTSTRAP = [
  { iata: 'P4', icao: 'APK', name: 'Air Peace', country: 'NG', domestic: true },
  { iata: 'QI', icao: 'IAN', name: 'Ibom Air', country: 'NG', domestic: true },
  { iata: 'U5', icao: 'UNA', name: 'United Nigeria Airlines', country: 'NG', domestic: true },
  { iata: 'AJ', icao: 'NIG', name: 'Aero Contractors', country: 'NG', domestic: true },
  { iata: 'EK', icao: 'UAE', name: 'Emirates', country: 'AE', domestic: false },
  { iata: 'QR', icao: 'QTR', name: 'Qatar Airways', country: 'QA', domestic: false },
  { iata: 'TK', icao: 'THY', name: 'Turkish Airlines', country: 'TR', domestic: false },
  { iata: 'ET', icao: 'ETH', name: 'Ethiopian Airlines', country: 'ET', domestic: false },
  { iata: 'BA', icao: 'BAW', name: 'British Airways', country: 'GB', domestic: false },
  { iata: 'AF', icao: 'AFR', name: 'Air France', country: 'FR', domestic: false },
  { iata: 'KL', icao: 'KLM', name: 'KLM Royal Dutch Airlines', country: 'NL', domestic: false },
  { iata: 'LH', icao: 'DLH', name: 'Lufthansa', country: 'DE', domestic: false },
  { iata: 'MS', icao: 'MSR', name: 'EgyptAir', country: 'EG', domestic: false },
  { iata: 'KQ', icao: 'KQA', name: 'Kenya Airways', country: 'KE', domestic: false },
  { iata: 'WB', icao: 'RWD', name: 'RwandAir', country: 'RW', domestic: false },
  { iata: 'AT', icao: 'RAM', name: 'Royal Air Maroc', country: 'MA', domestic: false },
  { iata: 'SA', icao: 'SAA', name: 'South African Airways', country: 'ZA', domestic: false },
];

export function logoFor(iata: string): string {
  return `https://images.kiwi.com/airlines/64/${encodeURIComponent(iata)}.png`;
}
