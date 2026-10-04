import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import {
  CustomerPreferences,
  PreferenceOptions,
  fetchPreferenceOptions,
  fetchPreferences,
  updatePreferences,
} from '../../services/wmpc.service';
import { useAppSelector } from '../../store';
import { colors, radius, spacing, typography } from '../../theme/tokens';

/**
 * Customer Marketplace Experience §20/§35 — mobile settings.
 * Currency and language options come from the backend, and wallet
 * auto-deduct is the SAME flag the server-side checkout planner reads.
 * Nothing is stored only on the device.
 */
const LANGUAGE_LABEL: Record<string, string> = {
  en: 'English',
  fr: 'Français',
  yo: 'Yorùbá',
  ig: 'Igbo',
  ha: 'Hausa',
  ar: 'العربية',
  es: 'Español',
};

export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector((s) => s.auth.user);
  const [preferences, setPreferences] = useState<CustomerPreferences | null>(null);
  const [options, setOptions] = useState<PreferenceOptions>({ currencies: [], languages: ['en'] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [prefs, opts] = await Promise.all([fetchPreferences(), fetchPreferenceOptions()]);
    if (!prefs) setError('Could not load your settings. Pull to retry.');
    setPreferences(prefs);
    setOptions(opts);
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    load().finally(() => setLoading(false));
  }, [user, load]);

  const save = useCallback(async (patch: Record<string, unknown>) => {
    setSaving(true);
    setError('');
    const updated = await updatePreferences(patch);
    if (updated) setPreferences(updated);
    else setError('Could not save that change.');
    setSaving(false);
  }, []);

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Settings</Text>
        <EmptyState
          icon="⚙️"
          title="Sign in to manage settings"
          message="Your currency, language and payment preferences are tied to your WMPC account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate('Auth')}
        />
      </View>
    );
  }

  if (loading) return <Loading label="Loading settings…" />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}>
      <Text style={styles.title}>Settings</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Currency</Text>
        <Text style={styles.cardBody}>Prices across WMPC are shown in this currency.</Text>
        <View style={styles.chipRow}>
          {options.currencies.map((currency) => {
            const active = preferences?.currency === currency.code;
            return (
              <Pressable
                key={currency.code}
                accessibilityRole="button"
                accessibilityLabel={`Set currency to ${currency.code}`}
                disabled={saving}
                onPress={() => void save({ currency: currency.code })}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {currency.symbol} {currency.code}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Language</Text>
        <View style={styles.chipRow}>
          {options.languages.map((language) => {
            const active = preferences?.language === language;
            return (
              <Pressable
                key={language}
                accessibilityRole="button"
                accessibilityLabel={`Set language to ${language}`}
                disabled={saving}
                onPress={() => void save({ language })}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {LANGUAGE_LABEL[language] ?? language.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Payments</Text>
        <View style={styles.switchRow}>
          <View style={styles.switchLabel}>
            <Text style={styles.switchTitle}>Use wallet automatically</Text>
            <Text style={styles.cardBody}>
              Your wallet is applied first and only the remainder goes to your payment method.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Use wallet balance automatically at checkout"
            value={Boolean(preferences?.wallet_auto_deduct)}
            disabled={saving}
            onValueChange={(value) => void save({ walletAutoDeduct: value })}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Privacy</Text>
        <View style={styles.switchRow}>
          <View style={styles.switchLabel}>
            <Text style={styles.switchTitle}>Nearby vendors</Text>
            <Text style={styles.cardBody}>Only your city and state are used — never your exact position.</Text>
          </View>
          <Switch
            accessibilityLabel="Use my location to show nearby vendors"
            value={Boolean(preferences?.location_sharing)}
            disabled={saving}
            onValueChange={(value) => void save({ locationSharing: value })}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.switchLabel}>
            <Text style={styles.switchTitle}>Offers and promotions</Text>
            <Text style={styles.cardBody}>Order and payment alerts are always sent.</Text>
          </View>
          <Switch
            accessibilityLabel="Send me offers and promotions"
            value={Boolean(preferences?.marketing_opt_in)}
            disabled={saving}
            onValueChange={(value) => void save({ marketingOptIn: value })}
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
  title: { ...typography.hero, color: colors.text.primary },
  error: { ...typography.body, color: colors.danger },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  cardTitle: { ...typography.subtitle, color: colors.text.primary },
  cardBody: { ...typography.caption, color: colors.text.secondary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  chipActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  chipText: { ...typography.caption, color: colors.text.secondary, fontWeight: '600' },
  chipTextActive: { color: colors.text.inverse },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  switchLabel: { flex: 1, gap: 2 },
  switchTitle: { ...typography.body, color: colors.text.primary, fontWeight: '600' },
});
