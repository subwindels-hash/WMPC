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

interface Props {
  mode: 'display' | 'shipping';
  onSave: (data: {
    locations: Location[];
    worldwide: boolean;
    ruleType: 'INCLUDE' | 'EXCLUDE';
  }) => void;
}

export default function AdvancedLocationSelector({ mode, onSave }: Props) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [worldwide, setWorldwide] = useState(true);
  const [ruleType, setRuleType] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');
  const [showSelector, setShowSelector] = useState(false);

  const addMockLocation = () => {
    const newLoc: Location = {
      country_id: 156,
      country_name: 'Nigeria',
      state_id: 253,
      state_name: 'Lagos',
      city_id: 4521,
      city_name: 'Ikeja',
    };
    const updated = [...locations, newLoc];
    setLocations(updated);
  };

  const removeLocation = (index: number) => {
    const updated = locations.filter((_, i) => i !== index);
    setLocations(updated);
  };

  const handleSave = () => {
    onSave({ locations, worldwide, ruleType });
    setShowSelector(false);
  };

  return (
    <div className="border rounded-xl p-5">
      <div className="flex justify-between items-center mb-4">
        <div>
          <span className="font-semibold">{mode === 'display' ? 'Display' : 'Shipping'} Locations</span>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={worldwide}
            onChange={(e) => setWorldwide(e.target.checked)}
          />
          Worldwide
        </label>
      </div>

      {!worldwide && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['INCLUDE', 'EXCLUDE'] as const).map(type => (
              <button
                key={type}
                onClick={() => setRuleType(type)}
                className={`px-4 py-1 text-sm rounded-full border ${ruleType === type ? 'bg-black text-white' : ''}`}
              >
                {type}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowSelector(true)}
            className="text-sm px-4 py-2 border rounded-lg hover:bg-gray-50"
          >
            + Add Location
          </button>

          {locations.length > 0 && (
            <div className="space-y-2">
              {locations.map((loc, index) => (
                <div key={index} className="flex justify-between items-center bg-gray-50 px-3 py-2 rounded">
                  <span className="text-sm">
                    {[loc.country_name, loc.state_name, loc.city_name].filter(Boolean).join(' → ')}
                  </span>
                  <button onClick={() => removeLocation(index)} className="text-red-500">Remove</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <button
          onClick={handleSave}
          className="px-5 py-2 bg-black text-white text-sm rounded-lg"
        >
          Save {mode} Settings
        </button>
      </div>
    </div>
  );
}
