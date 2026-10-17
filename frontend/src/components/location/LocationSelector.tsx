'use client';

import AdvancedLocationSelector, { type LocationRuleEntry } from '@/components/location/AdvancedLocationSelector';

export type Location = LocationRuleEntry;

interface LocationSelectorProps {
  mode: 'display' | 'shipping';
  productId?: number;
  onChange: (locations: Location[], worldwide: boolean, ruleType: 'INCLUDE' | 'EXCLUDE') => void;
}

export default function LocationSelector({ mode, productId, onChange }: LocationSelectorProps) {
  return (
    <AdvancedLocationSelector
      mode={mode}
      productId={productId}
      onSave={({ locations, worldwide, ruleType }) => {
        onChange(locations, worldwide, ruleType);
      }}
    />
  );
}
