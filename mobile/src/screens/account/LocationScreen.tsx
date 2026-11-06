import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Panel,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, OptionChips } from "../../components/ui/Input";
import { useToast } from "../../components/feedback/Toast";
import { useAppDispatch, useAppSelector } from "../../store";
import { setLocation } from "../../store/locationSlice";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import useDetectedCountry from "../../hooks/useDetectedCountry";
import { countryName } from "../../lib/countryDetection";

type Props = NativeStackScreenProps<RootStackParamList, "Location">;

const STATES = [
  "FCT",
  "Lagos",
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

const CITIES = [
  "Abuja",
  "Lagos",
  "Port Harcourt",
  "Kano",
  "Ibadan",
  "Enugu",
  "Kaduna",
  "Benin City",
  "Jos",
  "Uyo",
];

export function LocationScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const current = useAppSelector((s) => s.location.location);
  const detectedCode = useDetectedCountry();
  const detectedName = detectedCode ? countryName(detectedCode) : "";
  const [city, setCity] = useState(current.city ?? "");
  const [state, setState] = useState(current.state ?? "");
  const [address, setAddress] = useState(current.addressLine ?? "");
  const [country, setCountry] = useState(current.country ?? "");

  useEffect(() => {
    if (!current.country && detectedName && !country) setCountry(detectedName);
  }, [current.country, detectedName, country]);

  function save() {
    if (!country.trim()) {
      toast.error("Choose or enter your delivery country");
      return;
    }
    if (!city.trim()) {
      toast.error("Choose or enter your city");
      return;
    }
    dispatch(
      setLocation({
        country: country.trim(),
        state: state.trim(),
        city: city.trim(),
        addressLine: address.trim() || undefined,
        label: `${city.trim()}, ${country.trim()}`,
      }),
    );
    toast.success(`Delivering to ${city.trim()}, ${state.trim() || country.trim()}`);
    navigation.goBack();
  }

  const countryOptions = Array.from(new Set([
    detectedName,
    current.country,
    "Nigeria", "Ghana", "Kenya", "South Africa", "United Kingdom",
    "United States", "Canada", "United Arab Emirates", "India",
    "Germany", "France", "Brazil", "Australia",
  ].filter(Boolean))).map((item) => ({ value: item, label: item }));

  return (
    <Screen edges={false}>
      <AppHeader
        title="Delivery location"
        subtitle="Used for delivery estimates and vendor discovery"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <SectionHeader title="Where should we deliver?" />
          <View
            style={{
              flexDirection: "row",
              gap: spacing.sm,
              alignItems: "center",
              marginBottom: spacing.md,
            }}
          >
            <Ionicons name="location" size={18} color={colors.primary[700]} />
            <Text style={styles.current}>
              {current.label || "Global — choose a delivery country and city"}
            </Text>
          </View>
          <View style={{ gap: spacing.md }}>
            <OptionChips
              label="Country"
              value={country}
              onChange={(value) => { setCountry(value); setState(""); setCity(""); }}
              options={countryOptions}
            />
            <Input
              label="Country (or enter another)"
              value={country}
              onChangeText={setCountry}
              placeholder="Delivery country"
            />
            {country === "Nigeria" ? (
              <OptionChips
                label="State"
                value={state}
                onChange={setState}
                options={STATES.map((item) => ({ value: item, label: item }))}
              />
            ) : (
              <Input
                label="State / region"
                value={state}
                onChangeText={setState}
              />
            )}
            {country === "Nigeria" ? (
              <OptionChips
                label="City"
                value={CITIES.includes(city) ? city : undefined}
                onChange={setCity}
                options={CITIES.map((item) => ({ value: item, label: item }))}
              />
            ) : null}
            <Input
              label="City (or enter another)"
              value={city}
              onChangeText={setCity}
              placeholder="City"
            />
            <Input
              label="Street address (optional)"
              value={address}
              onChangeText={setAddress}
              placeholder="House number, street and area"
              multiline
            />
          </View>
        </Panel>
        <Panel>
          <View
            style={{
              flexDirection: "row",
              gap: spacing.sm,
              alignItems: "center",
            }}
          >
            <Ionicons
              name="information-circle-outline"
              size={16}
              color={colors.text.muted}
            />
            <Text style={styles.hint}>
              Location is a device preference. Vendors confirm actual delivery
              coverage and fees when they fulfil your order.
            </Text>
          </View>
        </Panel>
        <Button title="Save location" onPress={save} size="lg" fullWidth />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  current: { ...typography.body, color: colors.text.primary, flex: 1 },
  hint: {
    ...typography.small,
    color: colors.text.muted,
    flex: 1,
    lineHeight: 16,
  },
});
