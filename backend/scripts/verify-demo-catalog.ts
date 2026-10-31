/** Read-only catalog audit. --checkout additionally creates and cancels a clearly labelled demo order (no payment). */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import { catalogPlatformContext } from '../src/services/storefront.service.js';
import { getVendorProductDetail } from '../src/services/vendorProduct.service.js';
import { createOrder, updateOrderStatus, payOrderWithWallet } from '../src/services/order.service.js';

async function main() {
  await withTenantContext(catalogPlatformContext(), async (tx) => {
    const products = await tx.product.findMany({ where: { is_demo: true }, include: { category: true, brand: true, media: true, attributes: true, variations: true, demo_metadata: true, vendor: { include: { vendor_profile: true } }, reviews: true, shipping_profile: true, pricing_rules: true, digital_product: true, service_extension: true, course_extension: true, animal_extension: true, inventory: true } });
    const issues: string[] = [];
    for (const p of products) {
      if (!p.demo_metadata || !p.category_id || !p.sku || !p.description || !p.short_description || !p.media.length || !p.attributes.length || !p.vendor.vendor_profile || p.sales_count !== 0) issues.push(`${p.id}: missing required catalog relation/field`);
      if (p.variations.length && p.stock !== p.variations.reduce((n,v) => n+v.stock,0)) issues.push(`${p.id}: variation stock mismatch`);
      if (p.reviews.some(r => !r.is_demo || r.is_verified_purchase)) issues.push(`${p.id}: unlabelled/verified sample review`);
      if (p.product_type === 'DIGITAL' && !p.digital_product) issues.push(`${p.id}: missing digital extension`);
      for (const m of p.media) if (m.url.startsWith('/images/') && !existsSync(resolve(process.cwd(), '../frontend/public', m.url.slice(1)))) issues.push(`${p.id}: missing image ${m.url}`);
    }
    const report = {
      products: products.length, provenance: products.filter(p => p.demo_metadata).length,
      categoryConnected: products.filter(p => p.category_id).length,
      brandConnected: products.filter(p => p.brand_id).length,
      withMedia: products.filter(p => p.media.length).length,
      withSpecifications: products.filter(p => p.attributes.length).length,
      withShipping: products.filter(p => p.shipping_profile).length,
      variable: products.filter(p => p.variations.length).length,
      variations: products.reduce((n,p) => n+p.variations.length,0),
      sampleReviews: products.reduce((n,p) => n+p.reviews.filter(r => r.is_demo).length,0),
      verifiedSampleReviews: products.reduce((n,p) => n+p.reviews.filter(r => r.is_demo && r.is_verified_purchase).length,0),
      digitalExtensions: products.filter(p => p.digital_product).length,
      serviceExtensions: products.filter(p => p.service_extension).length,
      courseExtensions: products.filter(p => p.course_extension).length,
      animalExtensions: products.filter(p => p.animal_extension).length,
      inventoryRows: products.filter(p => p.inventory).length,
      eventLinks: products.filter(p => p.event_id && p.ticket_type_id).length,
      subscriptionLinks: products.filter(p => p.subscription_plan_id).length,
      duplicateSkus: products.length - new Set(products.map(p => p.sku)).size,
      duplicateSlugs: products.length - new Set(products.map(p => p.slug)).size,
      issues,
    };
    console.log(JSON.stringify(report, null, 2));
    if (issues.length) process.exitCode = 1;
    if (process.argv.includes('--checkout')) {
      const customer = await tx.user.findFirst({ where: { email: 'sample.reviews@catalog.invalid' }, include: { role: true } });
      const p = products.find(p => p.variations.length && p.variations.some(v => v.stock > 0));
      if (!customer || !p) throw new Error('Checkout verification requires the local reference customer and a stocked demo variation');
      const v = p.variations.find(v => v.stock > 0)!;
      const other = products.find(x => x.vendor_id !== p.vendor_id)!;
      await getVendorProductDetail(other.vendor_id, p.id).then(() => { throw new Error('Cross-vendor product read unexpectedly succeeded'); }, (e: any) => { if (e.statusCode !== 403 && e.statusCode !== 404) throw e; });
      const order = await runWithTenantContext({ tenantId: customer.tenant_id, userId: customer.id, platformRole: 'CUSTOMER', tenantRole: null, serviceIdentity: 'demo-catalog-verification', requestId: `demo-check-${Date.now()}` }, () => createOrder({ customerId: customer.id, vendorId: p.vendor_id, items: [{ productId: p.id, variationId: v.id, productName: 'client tampering attempt', quantity: 1, unitPrice: 1 }], paymentMethod: 'WALLET', idempotencyKey: `demo-verification-${Date.now()}`, notes: 'DEMO verification only; cancelled before payment' }));
      console.log('Checkout snapshot', JSON.stringify({ id: order.id, is_demo: order.is_demo, item: order.items[0] }));
      if (!order.is_demo || order.items[0].variation_id !== v.id || !order.items[0].product_name.startsWith(p.name)) {
        await runWithTenantContext({ tenantId: customer.tenant_id, userId: customer.id, platformRole: 'CUSTOMER', tenantRole: null, serviceIdentity: 'demo-catalog-verification', requestId: `demo-cancel-failed-${Date.now()}` }, () => updateOrderStatus(order.id, 'CANCELLED', customer.id, 'Verification assertion failed; no payment collected'));
        throw new Error('Demo order provenance or authoritative item snapshot failed');
      }
      await payOrderWithWallet({ customerId: customer.id, vendorId: p.vendor_id, orderId: order.id, amount: Number(order.total_amount) }).then(() => { throw new Error('Demo payment unexpectedly accepted'); }, (e: any) => { if (e.code !== 'DEMO_PAYMENT_DISABLED') throw e; });
      await runWithTenantContext({ tenantId: customer.tenant_id, userId: customer.id, platformRole: 'CUSTOMER', tenantRole: null, serviceIdentity: 'demo-catalog-verification', requestId: `demo-cancel-${Date.now()}` }, () => updateOrderStatus(order.id, 'CANCELLED', customer.id, 'Demo verification complete; no payment collected'));
      console.log(JSON.stringify({ checkoutVerified: true, orderId: order.id, isDemo: order.is_demo, variationId: v.id, total: order.total_amount, paymentCollected: false, cancelled: true, crossVendorReadRejected: true, realPaymentRejected: true }));
    }
  });
}
main().catch(e => { console.error(e); process.exitCode = 1; });
