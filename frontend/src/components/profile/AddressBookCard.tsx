'use client';

import { useCallback, useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Badge from '@/components/ui/Badge';
import {
  listAddresses,
  createAddress,
  updateAddress,
  archiveAddress,
  errorMessage,
  type DeliveryAddress,
  type DeliveryAddressInput,
} from '@/lib/delivery';
import toast from 'react-hot-toast';

const EMPTY_FORM: DeliveryAddressInput = {
  label: 'Home',
  recipientName: '',
  phone: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  postcode: '',
  country: 'NG',
  deliveryNotes: '',
  isDefault: false,
};

export default function AddressBookCard() {
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<DeliveryAddressInput>(EMPTY_FORM);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAddresses();
      setAddresses(Array.isArray(data) ? data : []);
    } catch {
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startNew() {
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 });
    setEditingId('new');
  }

  function startEdit(addr: DeliveryAddress) {
    setForm({
      label: addr.label || 'Home',
      recipientName: addr.recipient_name,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 || '',
      landmark: addr.landmark || '',
      city: addr.city,
      state: addr.state,
      postcode: addr.postcode || '',
      country: addr.country || 'NG',
      deliveryNotes: addr.delivery_notes || '',
      isDefault: addr.is_default,
    });
    setEditingId(addr.id);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: DeliveryAddressInput = {
        label: form.label?.trim() || 'Home',
        recipientName: form.recipientName.trim(),
        phone: form.phone.trim(),
        line1: form.line1.trim(),
        line2: form.line2?.trim() || null,
        landmark: form.landmark?.trim() || null,
        city: form.city.trim(),
        state: form.state.trim(),
        postcode: form.postcode?.trim() || null,
        country: (form.country || 'NG').trim().toUpperCase(),
        deliveryNotes: form.deliveryNotes?.trim() || null,
        isDefault: Boolean(form.isDefault),
      };
      if (editingId === 'new') {
        await createAddress(payload);
        toast.success('Delivery address saved');
      } else if (typeof editingId === 'number') {
        await updateAddress(editingId, payload);
        toast.success('Delivery address updated');
      }
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save address'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(id: number) {
    try {
      await updateAddress(id, { isDefault: true });
      toast.success('Default delivery address updated');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update default address'));
    }
  }

  async function handleDelete(id: number) {
    try {
      await archiveAddress(id);
      toast.success('Address removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not remove address'));
    }
  }

  return (
    <Card
      title="Saved Delivery Addresses"
      subtitle="Manage your shipping addresses for faster 1-click checkout across WMPC."
    >
      <div id="addresses" className="space-y-4">
        {editingId !== null ? (
          <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
            <h4 className="text-sm font-bold text-gray-900">
              {editingId === 'new' ? 'Add Delivery Address' : 'Edit Delivery Address'}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                id="addr-label"
                label="Label (Home, Office, Warehouse)"
                value={form.label || ''}
                onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
              />
              <Input
                id="addr-recipient"
                label="Recipient Full Name"
                required
                value={form.recipientName}
                onChange={(e) => setForm((p) => ({ ...p, recipientName: e.target.value }))}
              />
              <Input
                id="addr-phone"
                label="Phone Number"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
              <Input
                id="addr-line1"
                label="Street Address"
                required
                value={form.line1}
                onChange={(e) => setForm((p) => ({ ...p, line1: e.target.value }))}
              />
              <Input
                id="addr-city"
                label="City"
                required
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              />
              <Input
                id="addr-state"
                label="State / Region"
                required
                value={form.state}
                onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
              />
              <Input
                id="addr-landmark"
                label="Nearest Landmark (optional)"
                value={form.landmark || ''}
                onChange={(e) => setForm((p) => ({ ...p, landmark: e.target.value }))}
              />
              <Input
                id="addr-postcode"
                label="Postal Code (optional)"
                value={form.postcode || ''}
                onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value }))}
              />
            </div>
            <Input
              id="addr-notes"
              label="Courier Delivery Instructions (optional)"
              value={form.deliveryNotes || ''}
              onChange={(e) => setForm((p) => ({ ...p, deliveryNotes: e.target.value }))}
            />
            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={Boolean(form.isDefault)}
                onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                className="h-4 w-4"
              />
              Use as my default shipping address at checkout
            </label>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Address'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={startNew}>
              + Add New Address
            </Button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-gray-500">Loading saved addresses…</p>
        ) : addresses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 p-4 text-sm text-gray-500">
            No saved addresses yet. Add your home or office address so checkout fills it in automatically.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className={`rounded-xl border p-4 text-sm ${
                  addr.is_default ? 'border-orange-300 bg-orange-50/40' : 'border-gray-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-gray-900">{addr.label || 'Address'}</span>
                  {addr.is_default && <Badge variant="success">Default</Badge>}
                </div>
                <p className="mt-1 font-medium text-gray-800">{addr.recipient_name}</p>
                <p className="text-xs text-gray-600">{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</p>
                <p className="text-xs text-gray-600">{addr.city}, {addr.state} · {addr.country}</p>
                <p className="mt-0.5 text-xs text-gray-500">{addr.phone}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => startEdit(addr)}
                    className="font-semibold text-primary-700 hover:underline"
                  >
                    Edit
                  </button>
                  {!addr.is_default && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(addr.id)}
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      Set as Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(addr.id)}
                    className="ml-auto font-semibold text-rose-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
