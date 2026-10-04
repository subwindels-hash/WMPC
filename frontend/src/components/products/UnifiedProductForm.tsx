'use client';
import { useState } from 'react';
import ProductTypeSelector from './ProductTypeSelector';
import { ProductType } from '@/lib/commerceTypes';

interface Props {
  onSubmit: (data: any) => Promise<void>;
  initial?: any;
}

export default function UnifiedProductForm({ onSubmit, initial }: Props) {
  const [type, setType] = useState<ProductType>(initial?.product_type ?? 'PHYSICAL');
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(initial?.price ?? 0);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [sku, setSku] = useState('');
  // Never prefill a stock level the vendor did not state — a silent default
  // of 10 publishes availability that may not exist.
  const [stock, setStock] = useState(initial?.stock ?? 0);
  const [brandId, setBrandId] = useState<number | undefined>();
  const [tierName, setTierName] = useState('');
  const [benefits, setBenefits] = useState('');
  const [availability, setAvailability] = useState('{"days":[1,2,3,4,5],"slots":["09:00","11:00","14:00"],"buffer_min":15}');
  const [intakeForm, setIntakeForm] = useState('{"fields":[{"name":"requirements","type":"textarea","label":"Project Requirements","required":true}]}');
  const [milestones, setMilestones] = useState('[{"title":"Kickoff","description":"Initial consultation"}]');
  const [lessons, setLessons] = useState('[{"title":"Intro","duration_min":15}]');
  const [installmentTotal, setInstallmentTotal] = useState(0);
  const [installmentDeposit, setInstallmentDeposit] = useState(0);
  const [installmentCount, setInstallmentCount] = useState(3);
  const [animalCategory, setAnimalCategory] = useState('GOATS');
  const [species, setSpecies] = useState('');
  const [breed, setBreed] = useState('');
  const [sex, setSex] = useState('UNKNOWN');
  const [ageValue, setAgeValue] = useState<number>(0);
  const [ageUnit, setAgeUnit] = useState('MONTHS');
  const [weightValue, setWeightValue] = useState<number>(0);
  const [weightUnit, setWeightUnit] = useState('KG');
  const [pricingUnit, setPricingUnit] = useState('HEAD');
  const [fulfillmentOptions, setFulfillmentOptions] = useState('CUSTOMER_PICKUP,FARM_COLLECTION');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult('');
    try {
      const payload: any = { name, price: Number(price), description, stock: Number(stock), product_type: type, sku, brandId, tags: [] };
      // type-specific extensions
      if (type === 'SERVICE') {
        payload.intakeForm = intakeForm ? JSON.parse(intakeForm) : {};
        payload.milestones = milestones ? JSON.parse(milestones) : [];
      }
      if (type === 'COURSE') {
        payload.lessons = lessons ? JSON.parse(lessons) : [];
      }
      if (type === 'BOOKING') {
        payload.availability = availability ? JSON.parse(availability) : {};
      }
      if (type === 'MEMBERSHIP') {
        payload.tierName = tierName || 'Gold';
        payload.benefits = benefits ? benefits.split(',').map(b => b.trim()) : [];
      }
      if (type === 'INSTALLMENT') {
        payload.installment = { totalAmount: Number(installmentTotal) || Number(price), depositAmount: Number(installmentDeposit), installments: Number(installmentCount) };
      }
      if (type === 'ANIMAL') {
        payload.animal = {
          animalCategory,
          species,
          breed,
          sex,
          ageValue: Number(ageValue),
          ageUnit,
          weightValue: Number(weightValue),
          weightUnit,
          pricingUnit,
          quantity: Number(stock),
          fulfillmentOptions: fulfillmentOptions.split(',').map((x) => x.trim()).filter(Boolean),
          publish: true,
        };
      }
      await onSubmit(payload);
      setResult('✅ Product created — unified engine: polymorphic product_type + inherited wallet/escrow/search/analytics');
    } catch (err: any) {
      setResult('❌ ' + (err.message || 'Failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div>
        <h3 className="font-semibold mb-3">1. Choose Product Type (13 types — unified engine)</h3>
        <ProductTypeSelector value={type} onChange={setType} />
        <p className="text-xs text-gray-500 mt-2">Single `products` table + thin extension tables. Every type inherits Vendor Management, Orders, Wallet, Ledger, Escrow, Payments, Tax, Coupons, Affiliate (v4.8), AI Search, Analytics, Notifications, Reviews, Permissions, Audit Logs.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div><label htmlFor="name" className="text-sm font-medium">Name *</label><input id="name" className="w-full border rounded p-2" value={name} onChange={e => setName(e.target.value)} required /></div>
        <div><label htmlFor="price-ngn" className="text-sm font-medium">Price (NGN) *</label><input id="price-ngn" type="number" className="w-full border rounded p-2" value={price} onChange={e => setPrice(e.target.value as any)} required /></div>
        <div><label htmlFor="sku" className="text-sm font-medium">SKU</label><input id="sku" className="w-full border rounded p-2" value={sku} onChange={e => setSku(e.target.value)} placeholder="WMPC-SKU-001" /></div>
        <div><label htmlFor="stock" className="text-sm font-medium">Stock</label><input id="stock" type="number" className="w-full border rounded p-2" value={stock} onChange={e => setStock(e.target.value as any)} /></div>
      </div>

      <div><label htmlFor="description" className="text-sm font-medium">Description</label><textarea id="description" className="w-full border rounded p-2 h-24" value={description} onChange={e => setDescription(e.target.value)} /></div>

      {type === 'SERVICE' && (
        <div className="border rounded p-4 bg-gray-50 dark:bg-gray-800 space-y-3">
          <h4 className="font-semibold">Professional Service — intake form + milestones (reuses File Upload + Messaging Step 126)</h4>
          <div><label htmlFor="intake-form-json" className="text-xs">Intake Form JSON</label><textarea id="intake-form-json" className="w-full border rounded p-2 h-20 font-mono text-xs" value={intakeForm} onChange={e => setIntakeForm(e.target.value)} /></div>
          <div><label htmlFor="milestones-json" className="text-xs">Milestones JSON</label><textarea id="milestones-json" className="w-full border rounded p-2 h-20 font-mono text-xs" value={milestones} onChange={e => setMilestones(e.target.value)} /></div>
        </div>
      )}

      {type === 'COURSE' && (
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10 space-y-3">
          <h4 className="font-semibold">Hosted Course — chapters/lessons/quizzes (reuses Step 167 certificates + Step 181 AI tutor)</h4>
          <div><label htmlFor="lessons-json-title-duration-min" className="text-xs">Lessons JSON [{'{'} title, duration_min {'}'}]</label><textarea id="lessons-json-title-duration-min" className="w-full border rounded p-2 h-20 font-mono text-xs" value={lessons} onChange={e => setLessons(e.target.value)} /></div>
        </div>
      )}

      {type === 'BOOKING' && (
        <div className="border rounded p-4 bg-green-50 dark:bg-green-900/10 space-y-3">
          <h4 className="font-semibold">Appointment Booking — availability + timezone (reuses Step 174 Calendar + Step 152 Notification Center)</h4>
          <div><label htmlFor="availability-json" className="text-xs">Availability JSON</label><textarea id="availability-json" className="w-full border rounded p-2 h-20 font-mono text-xs" value={availability} onChange={e => setAvailability(e.target.value)} /></div>
        </div>
      )}

      {type === 'MEMBERSHIP' && (
        <div className="border rounded p-4 bg-purple-50 dark:bg-purple-900/10 space-y-3">
          <h4 className="font-semibold">Membership — tiers + benefits (reuses Step 11 billing + Step 157 tiering)</h4>
          <div className="grid md:grid-cols-2 gap-3">
            <input className="border rounded p-2" placeholder="Tier name e.g. Gold" value={tierName} onChange={e => setTierName(e.target.value)} />
            <input className="border rounded p-2" placeholder="Benefits comma separated" value={benefits} onChange={e => setBenefits(e.target.value)} />
          </div>
        </div>
      )}

      {type === 'INSTALLMENT' && (
        <div className="border rounded p-4 bg-yellow-50 dark:bg-yellow-900/10 space-y-3">
          <h4 className="font-semibold">Flexible Payment — installments on Wallet/Ledger (no new ledger)</h4>
          <div className="grid md:grid-cols-3 gap-3">
            <input type="number" className="border rounded p-2" placeholder="Total" value={installmentTotal || price} onChange={e => setInstallmentTotal(Number(e.target.value))} />
            <input type="number" className="border rounded p-2" placeholder="Deposit" value={installmentDeposit} onChange={e => setInstallmentDeposit(Number(e.target.value))} />
            <input type="number" className="border rounded p-2" placeholder="Count" value={installmentCount} onChange={e => setInstallmentCount(Number(e.target.value))} />
          </div>
          <p className="text-xs text-gray-500">Each installment is a scheduled ledger entry (existing double-entry). Reminders via Notification Center.</p>
        </div>
      )}

      {type === 'ANIMAL' && (
        <div className="border rounded p-4 bg-emerald-50 dark:bg-emerald-900/10 space-y-3">
          <h4 className="font-semibold">Animal &amp; Livestock — unified catalog, cart, checkout, wallet, order and fulfillment</h4>
          <p className="text-xs text-gray-600">Health, permit and certification records are vendor-provided until WMPC/admin verification is recorded. The module never fabricates missing legal or health data.</p>
          <div className="grid md:grid-cols-3 gap-3">
            <select className="border rounded p-2" value={animalCategory} onChange={(e) => setAnimalCategory(e.target.value)}>
              {['LIVESTOCK','POULTRY','BIRDS','FISH_AQUACULTURE','RABBITS','GOATS','SHEEP','CATTLE','OTHER'].map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
            <input className="border rounded p-2" placeholder="Species" value={species} onChange={(e) => setSpecies(e.target.value)} />
            <input className="border rounded p-2" placeholder="Breed" value={breed} onChange={(e) => setBreed(e.target.value)} />
            <select className="border rounded p-2" value={sex} onChange={(e) => setSex(e.target.value)}><option>MALE</option><option>FEMALE</option><option>UNKNOWN</option></select>
            <input type="number" className="border rounded p-2" placeholder="Age value" value={ageValue} onChange={(e) => setAgeValue(Number(e.target.value))} />
            <select className="border rounded p-2" value={ageUnit} onChange={(e) => setAgeUnit(e.target.value)}><option>DAYS</option><option>WEEKS</option><option>MONTHS</option><option>YEARS</option></select>
            <input type="number" className="border rounded p-2" placeholder="Weight" value={weightValue} onChange={(e) => setWeightValue(Number(e.target.value))} />
            <select className="border rounded p-2" value={weightUnit} onChange={(e) => setWeightUnit(e.target.value)}><option>KG</option><option>LB</option><option>HEAD</option></select>
            <select className="border rounded p-2" value={pricingUnit} onChange={(e) => setPricingUnit(e.target.value)}><option>HEAD</option><option>KG</option><option>LOT</option><option>UNIT</option></select>
          </div>
          <input className="w-full border rounded p-2" placeholder="Fulfillment options comma-separated: CUSTOMER_PICKUP,FARM_COLLECTION,APPROVED_ANIMAL_TRANSPORT" value={fulfillmentOptions} onChange={(e) => setFulfillmentOptions(e.target.value)} />
        </div>
      )}

      <button type="submit" disabled={loading} className="w-full bg-black text-white rounded py-3 font-semibold disabled:opacity-50">
        {loading ? 'Creating...' : `Create ${type} Product — Unified Engine`}
      </button>
      {result && <div className="p-3 rounded bg-gray-100 dark:bg-gray-800 text-sm">{result}</div>}
    </form>
  );
}
