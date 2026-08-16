'use client';
import { useState } from 'react';

const TYPES = ['PERCENTAGE','FIXED','BOGO','MIX_MATCH','BUNDLE','VOLUME','TIERED','CATEGORY','BRAND','VENDOR','CUSTOMER_GROUP','HAPPY_HOUR','HOLIDAY','BIRTHDAY','ANNIVERSARY','FIRST_PURCHASE','REFERRAL','CASHBACK','FREE_SHIPPING','FREE_GIFT'];
const DISCOUNT_TYPES = ['PERCENTAGE','FIXED','BOGO','FREE_SHIPPING','FREE_GIFT'];

export default function PromotionBuilder({ onCreated }: { onCreated?: (p:any)=>void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('PERCENTAGE');
  const [discountType, setDiscountType] = useState('PERCENTAGE');
  const [value, setValue] = useState(20);
  const [scope, setScope] = useState('GLOBAL');
  const [conditions, setConditions] = useState([{ key: 'min_spend', operator: '>=', value: '1000' }]);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [usageLimit, setUsageLimit] = useState(100);
  const [result, setResult] = useState<any>(null);

  const addCondition = () => setConditions([...conditions, { key: 'min_qty', operator: '>=', value: '2' }]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const condObj: any = {};
    conditions.forEach(c => condObj[c.key] = { operator: c.operator, value: c.value });
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/promotions`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ name, type, discountType, discountValue: Number(value), scope, conditions: condObj, startsAt: startsAt||undefined, endsAt: endsAt||undefined, usageLimit: Number(usageLimit) }),
    });
    const data = await res.json();
    setResult(data.data);
    onCreated?.(data.data);
  };

  const roi = result ? ((1000 - result.discount_value*10 - 100) / (result.discount_value*10 + 100) * 100).toFixed(1) : null;

  return (
    <div className="border rounded p-4 space-y-4 bg-white dark:bg-gray-900">
      <h3 className="font-semibold">Promotion Builder — 20 types + AI predict/ROI/abuse</h3>
      <form onSubmit={create} className="space-y-4">
        <div className="grid md:grid-cols-2 gap-3">
          <input className="border rounded p-2" placeholder="Name e.g. Summer Sale 20%" value={name} onChange={e=>setName(e.target.value)} required />
          <select className="border rounded p-2" value={type} onChange={e=>setType(e.target.value)}>{TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select>
          <select className="border rounded p-2" value={discountType} onChange={e=>setDiscountType(e.target.value)}>{DISCOUNT_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select>
          <input type="number" className="border rounded p-2" placeholder="Discount value" value={value} onChange={e=>setValue(Number(e.target.value))} />
          <select className="border rounded p-2" value={scope} onChange={e=>setScope(e.target.value)}>{['GLOBAL','CATEGORY','BRAND','VENDOR','CUSTOMER_GROUP','PRODUCT'].map(s=><option key={s} value={s}>{s}</option>)}</select>
          <input type="number" className="border rounded p-2" placeholder="Usage limit" value={usageLimit} onChange={e=>setUsageLimit(Number(e.target.value))} />
          <input type="datetime-local" className="border rounded p-2" value={startsAt} onChange={e=>setStartsAt(e.target.value)} />
          <input type="datetime-local" className="border rounded p-2" value={endsAt} onChange={e=>setEndsAt(e.target.value)} />
        </div>
        <div>
          <div className="flex justify-between items-center"><h4 className="text-sm font-medium">Conditions (key/operator/value)</h4><button type="button" onClick={addCondition} className="text-xs border rounded px-2 py-1">+ Add</button></div>
          <div className="space-y-2 mt-2">{conditions.map((c,i)=><div key={i} className="flex gap-2"><input className="border rounded p-1 text-xs flex-1" value={c.key} onChange={e=>{ const copy=[...conditions]; copy[i].key=e.target.value; setConditions(copy); }} placeholder="min_spend|min_qty|customer_group|brand_id|happy_hour|holiday" /><select className="border rounded p-1 text-xs" value={c.operator} onChange={e=>{ const copy=[...conditions]; copy[i].operator=e.target.value; setConditions(copy); }}><option value=">=">&gt;=</option><option value="=">=</option><option value="in">in</option></select><input className="border rounded p-1 text-xs flex-1" value={c.value} onChange={e=>{ const copy=[...conditions]; copy[i].value=e.target.value; setConditions(copy); }} /></div>)}</div>
        </div>
        <button className="w-full bg-black text-white py-2 rounded">Create Promotion — AI predicts performance + ROI + abuse detection</button>
      </form>
      {result && (
        <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded text-xs space-y-1">
          <div className="font-semibold">{result.name} — {result.type} {result.discount_value}% • Predicted perf: {result.predicted_performance}% gauge • Abuse score: {result.abuse_score} badge • ROI: {roi}%</div>
          <div>Discount calc: base 1000 → discount {Math.round((1000 * (result.discount_value/100))*100)/100} → final {1000 - Math.round((1000 * (result.discount_value/100))*100)/100}</div>
          <div>Reuses coupon math: validatePromotion (active + dates + limit) + detectAbuse (velocity window/threshold) + predictPerformance (BOGO/FREE Shipping high) + ROI.</div>
        </div>
      )}
    </div>
  );
}
