'use client';
import UnifiedProductForm from '@/components/products/UnifiedProductForm';

export default function NewProductPage() {
  const handleSubmit = async (data: any) => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    // 1. Create base product
    const res = await fetch(`${apiUrl}/api/v1/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: data.name, description: data.description, price: data.price, stock: data.stock, status: 'DRAFT' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error?.message || 'Create failed');
    }
    const product = await res.json();
    const productId = product.data?.id ?? product.id;

    // 2. Set product_type
    await fetch(`${apiUrl}/api/v1/unified-products/${productId}/type`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ type: data.product_type }),
    });

    // 3. Create type-specific extension via unified-product routes
    const extMap: Record<string, string> = {
      SERVICE: 'service',
      COURSE: 'course',
      BOOKING: 'booking',
      MEMBERSHIP: 'membership',
      STREAM: 'stream',
      COMMUNITY: 'community',
      ANIMAL: 'animal',
    };
    const extKey = extMap[data.product_type];
    if (extKey) {
      let extPayload: any = {};
      if (data.product_type === 'SERVICE') extPayload = { intakeForm: data.intakeForm, milestones: data.milestones };
      if (data.product_type === 'COURSE') extPayload = { lessons: data.lessons, certificateTemplate: 'default' };
      if (data.product_type === 'BOOKING') extPayload = { availability: data.availability, timezone: 'Africa/Lagos', maxPerSlot: 1 };
      if (data.product_type === 'MEMBERSHIP') extPayload = { tierName: data.tierName, benefits: data.benefits };
      if (data.product_type === 'STREAM') extPayload = { drmEnabled: false };
      if (data.product_type === 'COMMUNITY') extPayload = { description: data.description, accessType: 'PAID' };
      if (data.product_type === 'ANIMAL') extPayload = data.animal;

      await fetch(`${apiUrl}/api/v1/unified-products/${productId}/extension/${extKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(extPayload),
      });
    }

    // 4. If installment, create plan
    if (data.installment) {
      await fetch(`${apiUrl}/api/v1/installments/${productId}/plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ totalAmount: data.installment.totalAmount, depositAmount: data.installment.depositAmount, installments: data.installment.installments }),
      });
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">New Product — Unified Commerce Product Engine (13 types)</h1>
      <UnifiedProductForm onSubmit={handleSubmit} />
    </div>
  );
}
