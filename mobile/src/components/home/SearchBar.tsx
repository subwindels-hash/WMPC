import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export function SearchBar({
  value,
  onChangeText,
  onSubmit,
  onImageSearch,
  onVoiceSearch,
  placeholder = 'Search for products, brands and more...',
  imageEnabled = true,
  voiceEnabled = true,
}: {
  value: string;
  onChangeText: (t: string) => void;
  onSubmit?: () => void;
  onImageSearch?: () => void;
  onVoiceSearch?: () => void;
  placeholder?: string;
  imageEnabled?: boolean;
  voiceEnabled?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.inputRow}>
        <Text style={styles.icon}>🔎</Text>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          returnKeyType="search"
          placeholder={placeholder}
          placeholderTextColor={colors.text.muted}
          style={styles.input}
          accessibilityLabel="Search WMPC"
        />
      </View>
      <View style={styles.actions}>
        {imageEnabled ? (
          <Pressable onPress={onImageSearch} style={styles.action} accessibilityLabel="Image search">
            <Text style={styles.actionIcon}>📸</Text>
            <Text style={styles.actionLabel}>Image</Text>
          </Pressable>
        ) : null}
        {voiceEnabled ? (
          <Pressable onPress={onVoiceSearch} style={styles.action} accessibilityLabel="Voice search">
            <Text style={styles.actionIcon}>🎤</Text>
            <Text style={styles.actionLabel}>Voice</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  icon: { fontSize: 16 },
  input: { flex: 1, paddingVertical: 12, fontSize: 14, color: colors.text.primary },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary[50],
    borderRadius: radius.md,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.primary[100],
  },
  actionIcon: { fontSize: 16 },
  actionLabel: { ...typography.caption, fontWeight: '600', color: colors.primary[700] },
});
