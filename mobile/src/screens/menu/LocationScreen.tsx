import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAppDispatch, useAppSelector } from '../../store';
import { setLocation } from '../../store/locationSlice';
import { colors, spacing, typography } from '../../theme/tokens';

export function LocationScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const current = useAppSelector((s) => s.location.location);
  const [country, setCountry] = useState(current.country);
  const [state, setState] = useState(current.state ?? '');
  const [city, setCity] = useState(current.city);
  const [addressLine, setAddressLine] = useState(current.addressLine ?? '');

  function save() {
    dispatch(
      setLocation({
        country: country.trim() || 'Nigeria',
        state: state.trim() || undefined,
        city: city.trim() || 'Lagos',
        addressLine: addressLine.trim() || undefined,
      })
    );
    navigation.goBack();
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 16 }]}>
      <Text style={styles.title}>Delivery location</Text>
      <Text style={styles.sub}>Uses the existing WMPC location system — not a separate address database.</Text>
      <View style={styles.form}>
        <Input label="Country" value={country} onChangeText={setCountry} />
        <Input label="State / province" value={state} onChangeText={setState} />
        <Input label="City" value={city} onChangeText={setCity} />
        <Input label="Address" value={addressLine} onChangeText={setAddressLine} placeholder="Street, landmark" />
        <Button title="Save location" onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, padding: spacing.xl },
  title: { ...typography.hero },
  sub: { ...typography.caption, color: colors.text.secondary, marginBottom: spacing.xl },
  form: { gap: spacing.md },
});
