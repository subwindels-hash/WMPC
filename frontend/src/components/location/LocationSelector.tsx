'use client';

import { useState } from 'react';

interface Location {
  country_id: number;
  country_name: string;
  state_id?: number;
  state_name?: string;
  city_id?: number;
  city_name?: string;
}

interface LocationSelectorProps {
  mode: 'display' | 'shipping';
  onChange: (locations: Location[], worldwide: boolean, ruleType: 'INCLUDE' | 'EXCLUDE') => void;
}

export default function LocationSelector({ mode, onChange }: LocationSelectorProps) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [worldwide, setWorldwide] = useState(true);
  const [ruleType, setRuleType] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');

  const handleWorldwideChange = (value: boolean) => {
    setWorldwide(value);
    onChange(value ? [] : locations, value, ruleType);
  };

  const handleRuleTypeChange = (type: 'INCLUDE' | 'EXCLUDE') => {
    setRuleType(type);
    onChange(locations, worldwide, type);
  };

  // In a real implementation, this would open a searchable cascading dropdown
  const addLocation = () => {
    // Placeholder - in production this opens the advanced selector
    const newLoc: Location = {
      country_id: 156,
      country_name: 'Nigeria',
      state_id: 253,
      state_name: 'Lagos',
    };
    const updated = [...locations, newLoc];
    setLocations(updated);
    onChange(updated, worldwide, ruleType);
  };

  const removeLocation = (index: number) => {
    const updated = locations.filter((_, i) => i !== index);
    setLocations(updated);
    onChange(updated, worldwide, ruleType);
  };

  return (
    <div className="space-y-4 border rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div className="font-medium">Location Control ({mode})</div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={worldwide}
            onChange={(e) => handleWorldwideChange(e.target.checked)}
          />
          Worldwide
        </label>
      </div>

      {!worldwide && (
        <>
          <div className="flex gap-2">
            <button
              onClick={() => handleRuleTypeChange('INCLUDE')}
              className={`px-3 py-1 text-sm rounded ${ruleType === 'INCLUDE' ? 'bg-green-600 text-white' : 'bg-gray-200'}`}
            >
              Include
            </button>
            <button
              onClick={() => handleRuleTypeChange('EXCLUDE')}
              className={`px-3 py-1 text-sm rounded ${ruleType === 'EXCLUDE' ? 'bg-amber-600 text-white' : 'bg-gray-200'}`}
            >
              Exclude
            </button>
          </div>

          <button
            onClick={addLocation}
            className="text-sm px-3 py-1 border rounded hover:bg-gray-50"
          >
            + Add Location
          </button>

          {locations.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {locations.map((loc, index) => (
                <div key={index} className="flex items-center gap-1 bg-gray-100 px-2 py-1 rounded text-sm">
                  {[loc.country_name, loc.state_name, loc.city_name].filter(Boolean).join(', ')}
                  <button onClick={() => removeLocation(index)} className="text-red-500">×</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
