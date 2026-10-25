import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "../../theme/tokens";

export function SearchInput({
  value,
  onChangeText,
  onSubmit,
  placeholder = "Search for products, vendors, brands and more…",
  onImageSearch,
  onVoiceSearch,
  onBarcodeScan,
  autoFocus,
  style,
  onClear,
  editable = true,
  onPress,
}: {
  value: string;
  onChangeText?: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  onImageSearch?: () => void;
  onVoiceSearch?: () => void;
  /** Unified search mode 4 — opens the barcode/QR sheet. */
  onBarcodeScan?: () => void;
  autoFocus?: boolean;
  style?: ViewStyle;
  onClear?: () => void;
  editable?: boolean;
  onPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const content = (
    <View style={[styles.bar, focused && styles.barFocused, style]}>
      <Ionicons
        name="search"
        size={17}
        color={colors.text.muted}
        style={{ marginLeft: spacing.md }}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.text.faint}
        style={styles.input}
        returnKeyType="search"
        autoFocus={autoFocus}
        editable={editable}
        accessibilityLabel="Search marketplace"
        onPressIn={onPress}
      />
      {value.length > 0 && onClear ? (
        <Pressable
          onPress={onClear}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Ionicons name="close-circle" size={17} color={colors.text.faint} />
        </Pressable>
      ) : null}
      {onVoiceSearch ? (
        <Pressable
          onPress={onVoiceSearch}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Voice search"
          style={styles.iconAction}
        >
          <Ionicons name="mic-outline" size={19} color={colors.chrome[800]} />
        </Pressable>
      ) : null}
      {onBarcodeScan ? (
        <Pressable
          onPress={onBarcodeScan}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Scan a barcode or QR code"
          style={styles.iconAction}
        >
          <Ionicons name="barcode-outline" size={19} color={colors.chrome[800]} />
        </Pressable>
      ) : null}
      {onImageSearch ? (
        <Pressable
          onPress={onImageSearch}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Search by image"
          style={styles.iconAction}
        >
          <Ionicons
            name="camera-outline"
            size={19}
            color={colors.chrome[800]}
          />
        </Pressable>
      ) : null}
      {onSubmit ? (
        <Pressable
          onPress={onSubmit}
          accessibilityRole="button"
          accessibilityLabel="Search"
          style={styles.submit}
        >
          <Ionicons name="search" size={17} color="#ffffff" />
        </Pressable>
      ) : null}
    </View>
  );
  if (onPress && !editable) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="search"
        accessibilityLabel="Open search"
      >
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.silver[300],
    borderRadius: radius.md,
    height: 44,
    overflow: "hidden",
  },
  barFocused: { borderColor: colors.primary[500] },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.text.primary,
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  iconAction: {
    paddingHorizontal: 4,
    height: "100%",
    justifyContent: "center",
  },
  submit: {
    width: 46,
    height: "100%",
    backgroundColor: colors.primary[700],
    alignItems: "center",
    justifyContent: "center",
  },
});
