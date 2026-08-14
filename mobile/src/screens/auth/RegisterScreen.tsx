import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAppDispatch, useAppSelector } from '../../store';
import { clearAuthError, register } from '../../store/authSlice';
import { colors, spacing, typography } from '../../theme/tokens';

export function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
  });

  function set(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit() {
    dispatch(clearAuthError());
    await dispatch(
      register({
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
        roleName: 'CUSTOMER',
      })
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.brand}>🛍 WMPC</Text>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.sub}>One WMPC identity for every channel.</Text>
        <View style={styles.form}>
          <Input label="First name" value={form.firstName} onChangeText={(v) => set('firstName', v)} />
          <Input label="Last name" value={form.lastName} onChangeText={(v) => set('lastName', v)} />
          <Input
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={form.email}
            onChangeText={(v) => set('email', v)}
          />
          <Input
            label="Phone (optional)"
            keyboardType="phone-pad"
            value={form.phone}
            onChangeText={(v) => set('phone', v)}
            placeholder="+234…"
          />
          <Input
            label="Password"
            secureTextEntry
            value={form.password}
            onChangeText={(v) => set('password', v)}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Create account" onPress={onSubmit} loading={isLoading} />
        </View>
        <Pressable onPress={() => navigation.goBack()} style={{ marginTop: 16 }}>
          <Text style={styles.link}>
            Already have an account? <Text style={styles.linkBold}>Sign in</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: spacing.xl },
  brand: { ...typography.title, color: colors.primary[700], marginBottom: 8 },
  title: { ...typography.hero, color: colors.text.primary },
  sub: { ...typography.body, color: colors.text.secondary, marginBottom: spacing.xl },
  form: { gap: spacing.md },
  error: { ...typography.caption, color: colors.danger },
  link: { ...typography.body, color: colors.text.secondary, textAlign: 'center' },
  linkBold: { color: colors.primary[600], fontWeight: '700' },
});
