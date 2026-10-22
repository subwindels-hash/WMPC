import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  colors,
  radius,
  spacing,
  typography,
  TOUCH_TARGET,
} from "../../theme/tokens";

interface FieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  containerStyle?: ViewStyle;
  required?: boolean;
}

export function Input({
  label,
  error,
  hint,
  icon,
  containerStyle,
  required,
  style,
  ...props
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? (
            <Text style={{ color: colors.danger[600] }}> *</Text>
          ) : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          focused && styles.fieldFocused,
          error ? styles.fieldError : null,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={colors.text.muted}
            style={styles.icon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={colors.text.faint}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[styles.input, style]}
          accessibilityLabel={label ?? props.placeholder}
          {...props}
        />
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

interface TextAreaProps extends FieldProps {
  minHeight?: number;
}

export function TextArea({
  label,
  error,
  hint,
  containerStyle,
  required,
  style,
  ...props
}: TextAreaProps) {
  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? (
            <Text style={{ color: colors.danger[600] }}> *</Text>
          ) : null}
        </Text>
      ) : null}
      <TextInput
        multiline
        textAlignVertical="top"
        placeholderTextColor={colors.text.faint}
        accessibilityLabel={label ?? props.placeholder}
        style={[styles.textarea, error ? styles.fieldError : null, style]}
        {...props}
      />
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Labelled option group (radio-style chips) used by filters and checkout. */
export function OptionChips<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label?: string;
  options: { value: T; label: string; icon?: keyof typeof Ionicons.glyphMap }[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string;
}) {
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={option.label}
              style={[styles.chip, active && styles.chipActive]}
            >
              {option.icon ? (
                <Ionicons
                  name={option.icon}
                  size={15}
                  color={active ? colors.primary[800] : colors.text.secondary}
                />
              ) : null}
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={styles.switchRow}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.switchLabel}>{label}</Text>
        {description ? <Text style={styles.hint}>{description}</Text> : null}
      </View>
      <View
        style={[
          styles.switchTrack,
          value && styles.switchTrackOn,
          disabled && { opacity: 0.5 },
        ]}
      >
        <View style={[styles.switchThumb, value && styles.switchThumbOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.secondary,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    minHeight: TOUCH_TARGET,
  },
  fieldFocused: { borderColor: colors.primary[500], borderWidth: 1.5 },
  fieldError: { borderColor: colors.danger[500] },
  icon: { marginLeft: spacing.md },
  input: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text.primary,
  },
  textarea: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 96,
    fontSize: 15,
    color: colors.text.primary,
    backgroundColor: colors.surface,
  },
  error: { ...typography.small, color: colors.danger[600] },
  hint: { ...typography.small, color: colors.text.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    minHeight: 38,
  },
  chipActive: {
    borderColor: colors.primary[400],
    backgroundColor: colors.primary[50],
  },
  chipText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.text.secondary,
  },
  chipTextActive: { color: colors.primary[800], fontWeight: "800" },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 10,
  },
  switchLabel: {
    ...typography.body,
    fontWeight: "600",
    color: colors.text.primary,
  },
  switchTrack: {
    width: 46,
    height: 27,
    borderRadius: 14,
    backgroundColor: colors.silver[300],
    padding: 3,
    justifyContent: "center",
  },
  switchTrackOn: { backgroundColor: colors.primary[600] },
  switchThumb: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#ffffff",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  switchThumbOn: { alignSelf: "flex-end" },
});
