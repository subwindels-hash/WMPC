import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAppDispatch, useAppSelector } from '../../store';
import { clearAuthError, login } from '../../store/authSlice';
import { colors, spacing, typography } from '../../theme/tokens';
import { APP_FULL_NAME } from '../../theme/tokens';

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  async function onSubmit() {
    dispatch(clearAuthError());
    await dispatch(login({ email: email.trim(), password }));
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.brand}>🛍 WMPC</Text>
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.sub}>Sign in to {APP_FULL_NAME}</Text>

      <View style={styles.form}>
        <Input
          label="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
        />
        <Input
          label="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Sign in" onPress={onSubmit} loading={isLoading} />
      </View>

      <Pressable onPress={() => navigation.navigate('Register')} style={{ marginTop: 20 }}>
        <Text style={styles.link}>
          New to WMPC? <Text style={styles.linkBold}>Create account</Text>
        </Text>
      </Pressable>
      <Text style={styles.note}>
        Same account across Web, iOS, Android, Telegram & WhatsApp. No separate marketplace login.
      </Text>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.xl },
  brand: { ...typography.title, color: colors.primary[700], marginBottom: 8 },
  title: { ...typography.hero, color: colors.text.primary },
  sub: { ...typography.body, color: colors.text.secondary, marginBottom: spacing.xl },
  form: { gap: spacing.md },
  error: { ...typography.caption, color: colors.danger },
  link: { ...typography.body, color: colors.text.secondary, textAlign: 'center' },
  linkBold: { color: colors.primary[600], fontWeight: '700' },
  note: { ...typography.caption, color: colors.text.muted, textAlign: 'center', marginTop: spacing.xl },
});
