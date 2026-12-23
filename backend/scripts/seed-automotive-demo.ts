// Demo automotive inventory for LOCAL development only. Listings are clearly
// marked as demonstrations and use AI-generated illustrative images.
import '../src/loadEnv.js';
import { inTenant, defaultTenantId } from '../src/services/automotive/common.js';
import { withFreshTenantContext } from '../src/config/database.js';
import { authIdentityContext } from '../src/services/auth.service.js';
import { addCatalog, listings, reviewListing, saveListing } from '../src/services/mobility.service.js';

if (process.env.NODE_ENV === 'production') throw new Error('Demo automotive data must never be seeded in production');

const NOTE = 'WMPC demonstration listing, not a real vehicle or offer. The image is an AI-generated illustration and does not show this exact model.';
import { categoryFor } from '../src/services/automotive/listings.service.js';
import type { VehicleInput } from '../src/services/automotive/validation.js';

const car = (make: string, model: string, year: number, price: number, image: string, body_type: string, extra: Record<string, unknown> = {}) => ({
  make, model, year, price, body_type, image,
  condition: 'FOREIGN_USED', transmission: 'AUTOMATIC', fuel_type: 'PETROL', mileage_km: 42_000, color: 'Silver', country: 'NG', city: 'Lagos', state: 'Lagos', ...extra,
});

const CARS = [
  car('Mercedes-Benz', 'GLE 350', 2024, 85_000_000, 'suv', 'SUV', { mileage_km: 12_000, color: 'Black', city: 'Abuja', state: 'FCT', drivetrain: 'AWD', featured: true }),
  car('Toyota', 'Camry', 2019, 14_500_000, 'sedan', 'SEDAN', { drivetrain: 'FWD', featured: true }),
  car('Toyota', 'Hilux', 2022, 38_000_000, 'pickup', 'PICKUP', { fuel_type: 'DIESEL', color: 'White', condition: 'NIGERIAN_USED', drivetrain: '4WD', city: 'Port Harcourt', state: 'Rivers' }),
  car('Hyundai', 'Ioniq 5', 2024, 52_000_000, 'ev', 'SUV', { fuel_type: 'ELECTRIC', color: 'White', condition: 'BRAND_NEW', mileage_km: 0, drivetrain: 'RWD', featured: true }),
  car('Lexus', 'LS 500', 2023, 96_000_000, 'luxury', 'SEDAN', { color: 'Navy', mileage_km: 8_000, drivetrain: 'AWD' }),
  car('Honda', 'Accord', 2016, 8_900_000, 'sedan', 'SEDAN', { mileage_km: 118_000, condition: 'NIGERIAN_USED', city: 'Ibadan', state: 'Oyo' }),
  car('Lexus', 'RX 350', 2020, 41_000_000, 'suv', 'SUV', { color: 'Black', mileage_km: 56_000, drivetrain: 'AWD' }),
  car('Toyota', 'Corolla', 2015, 7_400_000, 'sedan', 'SEDAN', { mileage_km: 134_000, transmission: 'MANUAL', condition: 'NIGERIAN_USED' }),
];

/** Demo parts and bicycles, published through the same listing and review path as real ones. */
async function seedParts(vendorId: number) {
  const tenant = await defaultTenantId();
  const admin = await withFreshTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({ where: { email: 'superadmin@windels.com' } }));
  if (!admin) return;
  const existing = await listings({ vendorId });
  const brands: Array<[string, string]> = [['AUTOMOTIVE', 'Toyota'], ['AUTOMOTIVE', 'Honda'], ['MOTORCYCLE', 'Bajaj'], ['MOTORCYCLE', 'Honda'], ['BICYCLE', 'Trek'], ['BICYCLE', 'Giant']];
  for (const [kind, make] of brands) await addCatalog({ kind: kind as 'AUTOMOTIVE', make }).catch(() => undefined);
  const demo = [
    ['AUTOMOTIVE_PART', 'automotive-parts--brake-systems', 'Demo front brake pads', 'Bosch', 'DEMO-PAD', 28_000, 'brake-pads', { make: 'Toyota', model: 'Camry', yearFrom: 2018, yearTo: 2022, oemNumber: '04465-33480' }],
    ['MOTORCYCLE_PART', 'motorcycle-parts--chains-sprockets', 'Demo chain and sprocket kit', 'DID', 'DEMO-CHAIN', 18_500, 'chain-kit', { make: 'Bajaj', model: 'Boxer', engineCc: 100, partNumber: 'DID-428' }],
    ['BICYCLE', 'bicycles--mountain-bikes', 'Demo mountain bicycle', 'Trek', 'DEMO-BIKE', 310_000, 'bicycle', { bicycleType: 'Mountain', frameSize: 'M', wheelSize: '29' }],
  ] as const;
  for (const [listingType, slug, name, brand, sku, price, image, fitment] of demo) {
    if (existing.some((p) => p.sku === sku)) continue;
    const category = await withFreshTenantContext({ ...authIdentityContext(), tenantId: tenant }, (tx) => tx.productCategory.findUnique({ where: { slug } }));
    if (!category) { console.log(`Skipped ${name}: run scripts/seed-marketplace-categories.ts first`); continue; }
    const { productId } = await saveListing(vendorId, {
      listingType, categoryId: category.id, name, brand, sku, price, stock: 10, condition: 'NEW', currency: 'NGN',
      description: 'WMPC demonstration listing, not a real offer. The image is an AI-generated illustration.',
      images: [`/demo-cars/${image}.jpg`], shippingAvailable: true, deliveryLocation: 'Lagos', fitments: [fitment],
    });
    await reviewListing(admin.id, productId, true);
    console.log(`Demo listing: ${name}`);
  }
}

async function main() {
  const tenantId = await defaultTenantId();
  const vendor = await withFreshTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({ where: { email: 'vendor@windels.com' } }));
  if (!vendor) throw new Error('Run the base seed first (npm run db:seed)');
  const categories = await Promise.all(CARS.map((c) => categoryFor({ currency: 'NGN', ...c } as unknown as VehicleInput)));
  await inTenant(tenantId, null, async (tx) => {
    const seller = await tx.autoSeller.upsert({
      where: { user_id: vendor.id }, update: {},
      create: { tenant_id: tenantId, user_id: vendor.id, seller_type: 'DEALERSHIP', display_name: 'WMPC Demo Motors', phone: '+234 800 000 0000', country: 'NG', state: 'Lagos', city: 'Lagos', registration_number: 'DEMO-RC-0001', about: 'Demonstration dealership.', status: 'VERIFIED' },
    });
    let created = 0;
    for (const [index, { image, featured, ...c }] of (CARS as Array<ReturnType<typeof car> & { featured?: boolean }>).entries()) {
      const slug = `demo-${c.year}-${c.make}-${c.model}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (await tx.autoVehicle.findUnique({ where: { slug } })) continue;
      await tx.autoVehicle.create({
        data: {
          ...c, category_id: categories[index], slug, title: `${c.year} ${c.make} ${c.model}`, tenant_id: tenantId, seller_id: seller.id, description: NOTE, is_demo: true,
          images: [{ url: `/demo-cars/${image}.jpg`, kind: 'EXTERIOR' }, { url: '/demo-cars/interior.jpg', kind: 'INTERIOR' }],
          vin: `DEMOVIN000000${1000 + index}`, customs_status: c.condition === 'BRAND_NEW' ? 'NOT_APPLICABLE' : 'CLEARED',
          status: 'APPROVED', featured: !!featured, published_at: new Date(Date.now() - index * 3_600_000),
        },
      });
      created += 1;
    }
    console.log(`Automotive demo: ${created} vehicle(s) created for tenant ${tenantId}`);
  });
  await seedParts(vendor.id);
  process.exit(0);
}
main().catch((err) => { console.error(err); process.exit(1); });
