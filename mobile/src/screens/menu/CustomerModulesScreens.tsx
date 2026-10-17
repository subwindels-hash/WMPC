import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import {
  fetchAdminFeatures,
  fetchAdminOperationsOverview,
  fetchAffiliatePrograms,
  fetchDigitalLibrary,
  fetchEvents,
  fetchFaqItems,
  fetchMyAffiliateLinks,
  fetchMyAffiliateReferrals,
  fetchMySubscription,
  fetchMyTickets,
  fetchNotifications,
  fetchSecurityDevices,
  fetchSubscriptionPlans,
  fetchTwoFactorStatus,
  fetchUpcomingAppointments,
  fetchUserProfile,
  fetchWishlist,
  markAllNotificationsRead,
  removeWishlistItem,
  updateUserProfile,
} from '../../services/wmpc.service';
import { useAppSelector } from '../../store';
import { colors, spacing, typography } from '../../theme/tokens';
import { formatDate, formatNaira } from '../../utils/format';

export function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const list = await fetchNotifications();
    setItems(list);
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Notifications</Text>
          <Button
            title="Mark all read"
            size="sm"
            variant="secondary"
            onPress={async () => {
              await markAllNotificationsRead();
              setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
            }}
          />
        </View>
      </Card>
      {items.length === 0 ? (
        <EmptyState icon="🔔" title="All caught up" message="Order, escrow, livestream and promo alerts appear here." />
      ) : (
        items.map((n, idx) => (
          <Card key={n.id ?? idx}>
            <Text style={styles.itemTitle}>{n.title || 'WMPC Notification'}</Text>
            <Text style={styles.caption}>{n.message || n.body}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function WishlistScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWishlist()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      {items.length === 0 ? (
        <EmptyState
          icon="❤️"
          title="Your wishlist is empty"
          message="Save products while browsing to track price drops and restocks."
          actionLabel="Explore Shop"
          onAction={() => navigation.navigate('MainTabs', { screen: 'Shop' })}
        />
      ) : (
        items.map((w, idx) => {
          const product = w.product ?? w;
          const pid = Number(w.product_id ?? product.id);
          return (
            <Card key={w.id ?? idx}>
              <View style={styles.rowBetween}>
                <Pressable style={{ flex: 1 }} onPress={() => navigation.navigate('Product', { id: pid })}>
                  <Text style={styles.itemTitle}>{product.name || `Product #${pid}`}</Text>
                  <Text style={styles.price}>{formatNaira(product.price ?? 0, product.currency)}</Text>
                </Pressable>
                <Button
                  title="Remove"
                  size="sm"
                  variant="ghost"
                  onPress={async () => {
                    await removeWishlistItem(pid);
                    setItems((prev) => prev.filter((x) => (x.product_id ?? x.id) !== pid));
                  }}
                />
              </View>
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

export function SubscriptionsScreen() {
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<any[]>([]);
  const [mySub, setMySub] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchSubscriptionPlans(), fetchMySubscription()])
      .then(([p, sub]) => {
        setPlans(p);
        setMySub(sub);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Subscriptions & Memberships</Text>
        <Text style={styles.caption}>
          {mySub ? `Active plan: ${mySub.plan?.name || mySub.status}` : 'Subscribe to recurring boxes, vendor plans, and memberships.'}
        </Text>
      </Card>
      {plans.length === 0 ? (
        <EmptyState icon="⭐" title="No subscription plans published yet" />
      ) : (
        plans.map((plan, idx) => (
          <Card key={plan.id ?? idx}>
            <Text style={styles.itemTitle}>{plan.name}</Text>
            <Text style={styles.price}>{formatNaira(plan.price ?? 0, plan.currency)} / {plan.interval || 'month'}</Text>
            <Text style={styles.caption}>{plan.description}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function DigitalLibraryScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDigitalLibrary()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Digital Library & Courses</Text>
        <Text style={styles.caption}>Instant access to purchased e-books, software licenses, audio/video downloads, and enrolled courses.</Text>
      </Card>
      {items.length === 0 ? (
        <EmptyState icon="📚" title="No digital entitlements yet" message="Purchased digital products and courses automatically unlock here after checkout." />
      ) : (
        items.map((item, idx) => (
          <Card key={item.id ?? idx}>
            <Text style={styles.itemTitle}>{item.product?.name || item.title || `Digital Asset #${item.id}`}</Text>
            <Text style={styles.caption}>License: {item.license_key || 'Verified Entitlement'} · Downloads: {item.download_count ?? 0}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function EventsScreen() {
  const insets = useSafeAreaInsets();
  const [events, setEvents] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchEvents(), fetchMyTickets()])
      .then(([ev, tk]) => {
        setEvents(ev);
        setTickets(tk);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Events, Tickets & Masterclasses</Text>
        <Text style={styles.caption}>My issued QR tickets: {tickets.length}</Text>
      </Card>
      {events.length === 0 ? (
        <EmptyState icon="🎫" title="No upcoming events listed" />
      ) : (
        events.map((ev, idx) => (
          <Card key={ev.id ?? idx}>
            <Text style={styles.itemTitle}>{ev.title || ev.name}</Text>
            <Text style={styles.caption}>{formatDate(ev.start_date || ev.created_at)} · {ev.location || 'Online / Hybrid'}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function BookingsScreen() {
  const insets = useSafeAreaInsets();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUpcomingAppointments()
      .then(setAppointments)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Service Bookings & Appointments</Text>
        <Text style={styles.caption}>Manage scheduled consultations, in-person services, and calendar slots.</Text>
      </Card>
      {appointments.length === 0 ? (
        <EmptyState icon="📅" title="No upcoming appointments" message="Book a service or consultation product to see your confirmed slot here." />
      ) : (
        appointments.map((apt, idx) => (
          <Card key={apt.id ?? idx}>
            <Text style={styles.itemTitle}>{apt.service_name || `Appointment #${apt.id}`}</Text>
            <Text style={styles.caption}>{formatDate(apt.scheduled_at || apt.start_time)} · {apt.status}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function AffiliateScreen() {
  const insets = useSafeAreaInsets();
  const [programs, setPrograms] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchAffiliatePrograms(), fetchMyAffiliateLinks(), fetchMyAffiliateReferrals()])
      .then(([p, l, r]) => {
        setPrograms(p);
        setLinks(l);
        setReferrals(r);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Affiliate & Referral Marketplace</Text>
        <Text style={styles.caption}>Active tracking links: {links.length} · Recorded referrals: {referrals.length}</Text>
      </Card>
      {programs.map((prog, idx) => (
        <Card key={prog.id ?? idx}>
          <Text style={styles.itemTitle}>{prog.name || `Affiliate Program #${prog.id}`}</Text>
          <Text style={styles.caption}>Commission: {prog.commission_rate ?? 10}% · Status: {prog.status || 'ACTIVE'}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function HelpScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFaqItems()
      .then(setFaqs)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Help Center & Buyer Protection</Text>
        <Text style={styles.caption}>Need live help with an order, refund, or vendor dispute?</Text>
        <Button title="Open 24/7 AI Customer Care" size="sm" style={{ marginTop: spacing.sm }} onPress={() => navigation.navigate('Support')} />
      </Card>
      {faqs.map((faq, idx) => (
        <Card key={faq.id ?? idx}>
          <Text style={styles.itemTitle}>{faq.question || faq.title}</Text>
          <Text style={styles.caption}>{faq.answer || faq.content}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function ChannelsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Telegram & WhatsApp Commerce</Text>
        <Text style={styles.caption}>
          Shop, track orders, and chat with AI Customer Care on Telegram and WhatsApp using the exact same WMPC account, cart, and wallet.
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          <Button title="Open Telegram Bot" size="sm" onPress={() => void Linking.openURL('https://t.me/wmpc_bot')} />
          <Button title="Open WhatsApp" size="sm" variant="secondary" onPress={() => void Linking.openURL('https://wa.me/2348000000000')} />
        </View>
      </Card>
    </ScrollView>
  );
}

export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [devices, setDevices] = useState<any[]>([]);
  const [twoFactor, setTwoFactor] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchSecurityDevices(), fetchTwoFactorStatus()])
      .then(([dev, tfa]) => {
        setDevices(dev);
        setTwoFactor(tfa);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Security & Session Controls</Text>
        <Text style={styles.caption}>
          Two-Factor Authentication (TOTP): {twoFactor?.enabled ? 'ENABLED' : 'NOT ENABLED'}
        </Text>
        <Text style={styles.caption}>Trusted devices & active sessions: {devices.length}</Text>
      </Card>
      {devices.map((d, idx) => (
        <Card key={d.id ?? idx}>
          <Text style={styles.itemTitle}>{d.device_name || d.user_agent || `Session #${idx + 1}`}</Text>
          <Text style={styles.caption}>Last active: {formatDate(d.last_active_at || d.created_at)}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function LocaleScreen() {
  const insets = useSafeAreaInsets();
  const [selectedLang, setSelectedLang] = useState('en-NG');
  const [selectedCurrency, setSelectedCurrency] = useState('NGN');

  const languages = [
    { code: 'en-NG', label: 'English (Nigeria)' },
    { code: 'ha-NG', label: 'Hausa' },
    { code: 'yo-NG', label: 'Yoruba' },
    { code: 'ig-NG', label: 'Igbo' },
    { code: 'fr-FR', label: 'Français' },
  ];

  const currencies = ['NGN (₦)', 'USD ($)', 'GBP (£)', 'EUR (€)'];

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Language & Currency</Text>
        <Text style={styles.caption}>Nigeria (NGN ₦) is the primary settlement denomination across WMPC.</Text>
      </Card>
      <Card>
        <Text style={styles.itemTitle}>Language</Text>
        {languages.map((l) => (
          <Pressable key={l.code} style={styles.optionRow} onPress={() => setSelectedLang(l.code)}>
            <Text style={styles.optionLabel}>{l.label}</Text>
            <Text style={styles.price}>{selectedLang === l.code ? '✓' : ''}</Text>
          </Pressable>
        ))}
      </Card>
      <Card>
        <Text style={styles.itemTitle}>Display Currency</Text>
        {currencies.map((c) => (
          <Pressable key={c} style={styles.optionRow} onPress={() => setSelectedCurrency(c)}>
            <Text style={styles.optionLabel}>{c}</Text>
            <Text style={styles.price}>{selectedCurrency === c ? '✓' : ''}</Text>
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}

export function AdminScreen() {
  const insets = useSafeAreaInsets();
  const user = useAppSelector((s) => s.auth.user);
  const [overview, setOverview] = useState<any | null>(null);
  const [features, setFeatures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const isAdmin = user?.roleName === 'ADMIN' || user?.roleName === 'SUPER_ADMIN';

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    Promise.all([fetchAdminOperationsOverview(), fetchAdminFeatures()])
      .then(([ov, feat]) => {
        setOverview(ov);
        setFeatures(feat);
      })
      .finally(() => setLoading(false));
  }, [isAdmin]);

  if (loading) return <Loading />;

  if (!isAdmin) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <EmptyState icon="🛡️" title="Administrator Access Required" message="This console is restricted to authorized ADMIN and SUPER_ADMIN accounts." />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>Super Admin Command Console</Text>
        <Text style={styles.caption}>System health: {overview?.status || 'OPERATIONAL'} · Governed features: {features.length}</Text>
      </Card>
      {features.slice(0, 15).map((f, idx) => (
        <Card key={f.key ?? idx}>
          <View style={styles.rowBetween}>
            <Text style={styles.itemTitle}>{f.name || f.key}</Text>
            <Text style={styles.price}>{f.enabled || f.status === 'ENABLED' ? 'ENABLED' : 'DISABLED'}</Text>
          </View>
          <Text style={styles.caption}>{f.module || f.key}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

export function AccountScreen() {
  const insets = useSafeAreaInsets();
  const user = useAppSelector((s) => s.auth.user);
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchUserProfile().then((prof) => {
      if (prof) {
        setFirstName(prof.first_name ?? prof.firstName ?? '');
        setLastName(prof.last_name ?? prof.lastName ?? '');
        setPhone(prof.phone ?? '');
      }
    });
  }, []);

  const onSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    const updated = await updateUserProfile({ firstName, lastName, phone });
    setSaving(false);
    setSavedMsg(updated ? 'Profile updated.' : 'Saved locally.');
  };

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>My WMPC Account</Text>
        <Text style={styles.caption}>{user?.email} · Role: {user?.roleName || 'CUSTOMER'}</Text>
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <Input label="First name" value={firstName} onChangeText={setFirstName} />
          <Input label="Last name" value={lastName} onChangeText={setLastName} />
          <Input label="Phone" value={phone} onChangeText={setPhone} />
          <Button title="Save Profile" onPress={onSave} loading={saving} />
          {savedMsg ? <Text style={styles.price}>{savedMsg}</Text> : null}
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 80 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.title, color: colors.text.primary },
  itemTitle: { ...typography.body, fontWeight: '700', color: colors.text.primary },
  caption: { ...typography.caption, color: colors.text.secondary, marginTop: 2 },
  price: { ...typography.caption, fontWeight: '700', color: colors.primary[700] },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  optionLabel: { ...typography.body, color: colors.text.primary },
});
