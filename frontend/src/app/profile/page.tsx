'use client';

import { useEffect, useState, FormEvent } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import Navbar from '@/components/layout/Navbar';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import api from '@/lib/api';
import { REGISTRATION_COUNTRIES, DEFAULT_REGISTRATION_COUNTRY, dialCodeFor, swapPhoneDialCode } from '@/lib/countries';
import { User } from '@/types/auth.types';
import { ROLE_LABELS } from '@/lib/constants';
import AddressBookCard from '@/components/profile/AddressBookCard';
import PushNotificationSettings from '@/components/notificationCenter/PushNotificationSettings';

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    countryCode: DEFAULT_REGISTRATION_COUNTRY,
    avatarUrl: '',
    coverImageUrl: '',
    logoUrl: '',
  });
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);
  const [newsletterBusy, setNewsletterBusy] = useState(false);

  useEffect(() => {
    fetchProfile();
    api.get('/newsletters/subscription').then(response => setNewsletterSubscribed(response.data?.data?.subscribed === true)).catch(() => undefined);
  }, []);

  async function toggleNewsletter() {
    setNewsletterBusy(true);
    try {
      const response = await api.put('/newsletters/subscription', { subscribed: !newsletterSubscribed });
      setNewsletterSubscribed(response.data?.data?.subscribed === true);
      setMessage({ type: 'success', text: response.data?.data?.subscribed ? 'You are subscribed to WMPC newsletters.' : 'You have unsubscribed from WMPC newsletters.' });
    } catch (err: any) { setMessage({ type: 'error', text: err.response?.data?.error?.message || 'Could not update newsletter preference' }); }
    finally { setNewsletterBusy(false); }
  }

  async function fetchProfile() {
    setIsLoading(true);
    try {
      const res = await api.get('/users/profile');
      setUser(res.data.data);
      setEditForm({
        firstName: res.data.data.firstName,
        lastName: res.data.data.lastName,
        phone: res.data.data.phone || '',
        countryCode: res.data.data.countryCode || DEFAULT_REGISTRATION_COUNTRY,
        avatarUrl: res.data.data.avatarUrl || '',
        coverImageUrl: res.data.data.vendorProfile?.coverImageUrl || '',
        logoUrl: res.data.data.vendorProfile?.logoUrl || '',
      });
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await api.put('/users/profile', editForm);
      setUser(res.data.data);
      setIsEditing(false);
      setMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.error?.message || 'Update failed' });
    }
  }

  const isVendor = user?.roleName === 'VENDOR';
  const vp = user?.vendorProfile;

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <main className="max-w-3xl mx-auto px-4 py-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-6">My Profile</h1>

          {message && (
            <Alert
              variant={message.type === 'success' ? 'success' : 'error'}
              className="mb-6"
              onClose={() => setMessage(null)}
            >
              {message.text}
            </Alert>
          )}

          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin h-8 w-8 border-4 border-primary-600 border-t-transparent rounded-full" />
            </div>
          ) : user ? (
            <div className="space-y-6">
              <Card title="Personal Information" subtitle="Your account details">
                {isEditing ? (
                  <form onSubmit={handleUpdateProfile} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        id="firstName"
                        label="First name"
                        value={editForm.firstName}
                        onChange={(e) => setEditForm((p) => ({ ...p, firstName: e.target.value }))}
                        required
                      />
                      <Input
                        id="lastName"
                        label="Last name"
                        value={editForm.lastName}
                        onChange={(e) => setEditForm((p) => ({ ...p, lastName: e.target.value }))}
                        required
                      />
                    </div>
                    <Input
                      id="phone"
                      label="Phone"
                      value={editForm.phone}
                      onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                    />
                    <Input
                      id="avatarUrl"
                      label="Avatar image URL"
                      type="url"
                      value={editForm.avatarUrl}
                      onChange={(e) => setEditForm((p) => ({ ...p, avatarUrl: e.target.value }))}
                    />
                    {isVendor && (
                      <>
                        <Input
                          id="coverImageUrl"
                          label="Cover image URL"
                          type="url"
                          value={editForm.coverImageUrl}
                          onChange={(e) => setEditForm((p) => ({ ...p, coverImageUrl: e.target.value }))}
                        />
                        <Input
                          id="logoUrl"
                          label="Logo image URL"
                          type="url"
                          value={editForm.logoUrl}
                          onChange={(e) => setEditForm((p) => ({ ...p, logoUrl: e.target.value }))}
                        />
                      </>
                    )}
                    <div>
                      <label htmlFor="countryCode" className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                      <select
                        id="countryCode"
                        value={editForm.countryCode}
                        onChange={(e) => setEditForm((p) => {
                          const dial = dialCodeFor(e.target.value);
                          return { ...p, countryCode: e.target.value, phone: dial ? swapPhoneDialCode(p.phone, dial) : p.phone };
                        })}
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      >
                        {REGISTRATION_COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex gap-3">
                      <Button type="submit">Save</Button>
                      <Button type="button" variant="secondary" onClick={() => setIsEditing(false)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Name</span>
                      <span className="text-sm font-medium">{user.firstName} {user.lastName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Email</span>
                      <span className="text-sm font-medium">{user.email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Phone</span>
                      <span className="text-sm font-medium">{user.phone || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Role</span>
                      <Badge>{ROLE_LABELS[user.roleName] || user.roleName}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Status</span>
                      <Badge variant="success">{user.accountStatus}</Badge>
                    </div>
                    {user.avatarUrl && (
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-500">Avatar</span>
                        <img src={user.avatarUrl} alt="Avatar" className="h-8 w-8 rounded-full object-cover border border-gray-200" />
                      </div>
                    )}
                    <div className="pt-4">
                      <Button variant="secondary" onClick={() => setIsEditing(true)}>
                        Edit Profile
                      </Button>
                    </div>
                  </div>
                )}
              </Card>

              <AddressBookCard />

              <PushNotificationSettings />

              <Card title="WMPC Newsletter" subtitle="Marketplace news, offers, product updates and vendor opportunities">
                <div id="newsletter" className="flex flex-wrap items-center justify-between gap-4">
                  <div><p className="text-sm font-medium text-gray-900">{newsletterSubscribed ? 'Subscribed' : 'Not subscribed'}</p><p className="text-xs text-gray-500">Available to every WMPC customer, user and vendor. You control this preference.</p></div>
                  <Button variant={newsletterSubscribed ? 'secondary' : 'primary'} disabled={newsletterBusy} onClick={toggleNewsletter}>{newsletterBusy ? 'Updating…' : newsletterSubscribed ? 'Unsubscribe' : 'Subscribe by email'}</Button>
                </div>
              </Card>

              {isVendor && vp && (
                <Card title="Vendor Profile" subtitle="Your store information">
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Business Name</span>
                      <span className="text-sm font-medium">{vp.businessName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Type</span>
                      <Badge>{vp.vendorType}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Selling</span>
                      <span className="text-sm font-medium">{vp.whatAreYouSelling}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">Verified</span>
                      <Badge variant={vp.isVerified ? 'success' : 'warning'}>
                        {vp.isVerified ? 'Yes' : 'Pending'}
                      </Badge>
                    </div>
                    {vp.logoUrl && (
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-500">Logo</span>
                        <img src={vp.logoUrl} alt="Logo" className="h-10 w-10 rounded object-cover border border-gray-200" />
                      </div>
                    )}
                    {vp.coverImageUrl && (
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-500">Cover image</span>
                        <img src={vp.coverImageUrl} alt="Cover" className="h-12 w-24 rounded object-cover border border-gray-200" />
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </div>
          ) : (
            <p className="text-gray-500">Could not load profile.</p>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
