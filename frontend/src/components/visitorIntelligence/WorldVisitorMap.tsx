'use client';

import { useMemo, useState } from 'react';
import { geoEqualEarth, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { Topology, GeometryObject } from 'topojson-specification';
import type { GeoJsonProperties } from 'geojson';
import worldTopology from 'world-atlas/countries-110m.json';
import { COUNTRY_GEO } from './countryGeo';
import type { MapCountry } from './types';

// ============================================================
// Live visitor map — bubbles only, approximate locations.
//
// Privacy contract (see docs/security/visitor-intelligence-privacy-security.md):
// the API supplies ISO country codes and counts only. Bubble positions are
// country centroids from static geography data — never IP coordinates, never
// city-level points, never addresses. Country selection reveals aggregate
// counts for that country, nothing about individual visitors.
// ============================================================

const MAP_WIDTH = 960;
const MAP_HEIGHT = 500;

interface WorldVisitorMapProps {
  countries: MapCountry[];
  todayVisitors: number;
  onSelectCountry?: (iso2: string | null) => void;
}

function useWorldPaths() {
  return useMemo(() => {
    const topology = worldTopology as unknown as Topology;
    // The atlas ships TopoJSON with a `countries` object; the generic types
    // are wider than that guarantee, so narrow explicitly (unknown first).
    const countriesObject = (topology.objects as unknown as { countries: GeometryObject<GeoJsonProperties> })
      .countries;
    const geo = feature(topology, countriesObject) as unknown as FeatureCollection<Geometry>;
    const projection = geoEqualEarth().fitExtent(
      [
        [8, 8],
        [MAP_WIDTH - 8, MAP_HEIGHT - 8],
      ],
      geo,
    );
    const path = geoPath(projection);
    const countryPaths: Array<{ id: string; d: string | null }> = geo.features.map((f) => ({
      id: String(f.id ?? ''),
      d: path(f),
    }));
    return { projection, countryPaths };
  }, []);
}

export default function WorldVisitorMap({ countries, todayVisitors, onSelectCountry }: WorldVisitorMapProps) {
  const { projection, countryPaths } = useWorldPaths();
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const maxActive = Math.max(1, ...countries.map((c) => c.active));

  const bubbles = useMemo(() => {
    const out: Array<{ iso2: string; name: string; active: number; todaySessions: number; x: number; y: number; r: number }> = [];
    for (const country of countries) {
      const geo = COUNTRY_GEO[country.iso2];
      if (!geo) continue;
      const point = projection([geo.lng, geo.lat]);
      if (!point) continue;
      const [x, y] = point;
      const radius = 4 + Math.sqrt(country.active / maxActive) * 14;
      out.push({
        iso2: country.iso2,
        name: country.name || geo.name,
        active: country.active,
        todaySessions: country.todaySessions,
        x,
        y,
        r: radius,
      });
    }
    return out;
  }, [countries, projection, maxActive]);

  const unmapped = countries.filter((c) => !COUNTRY_GEO[c.iso2]);

  const select = (iso2: string | null) => {
    setSelected(iso2);
    onSelectCountry?.(iso2);
  };

  const selectedCountry = selected ? bubbles.find((b) => b.iso2 === selected) : undefined;

  return (
    <div className="space-y-3">
      <div className="relative w-full overflow-hidden rounded-lg border border-neutral-200 bg-slate-50">
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="block h-auto w-full"
          role="img"
          aria-label="Approximate live visitor distribution by country"
        >
          {/* Base countries (light) so the bubbles read against known borders. */}
          {countryPaths.map((c, index) => (
            <path
              key={`${c.id}-${index}`}
              d={c.d ?? undefined}
              className="fill-neutral-200 stroke-neutral-300"
              strokeWidth={0.5}
            />
          ))}
          {/* Highlighted selection */}
          {selected && (
            <path
              d={countryPaths.find((c) => c.id === COUNTRY_GEO[selected]?.id)?.d ?? undefined}
              className="fill-blue-100 stroke-blue-300"
              strokeWidth={0.8}
            />
          )}
          {/* Live bubbles — one per country with observed activity. */}
          {bubbles.map((bubble) => (
            <g key={bubble.iso2}>
              <circle
                cx={bubble.x}
                cy={bubble.y}
                r={bubble.r}
                className={`cursor-pointer stroke-white ${
                  selected === bubble.iso2
                    ? 'fill-blue-600/80'
                    : hovered === bubble.iso2
                      ? 'fill-blue-500/80'
                      : 'fill-blue-500/55'
                }`}
                strokeWidth={1}
                onClick={() => select(selected === bubble.iso2 ? null : bubble.iso2)}
                onMouseEnter={() => setHovered(bubble.iso2)}
                onMouseLeave={() => setHovered(null)}
              >
                <title>{`${bubble.name}: ${bubble.active} active (${bubble.todaySessions} sessions today)`}</title>
              </circle>
              {bubble.active > 0 && (
                <text
                  x={bubble.x}
                  y={bubble.y - bubble.r - 4}
                  textAnchor="middle"
                  className="fill-gray-700 text-[10px] font-medium"
                >
                  {bubble.name} · {bubble.active}
                </text>
              )}
            </g>
          ))}
        </svg>
        {bubbles.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
            No active sessions right now.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-500/70 align-middle" />
          Approximate country-level locations (never exact addresses or GPS)
        </span>
        <span>
          {todayVisitors} unique visitors today · {bubbles.length} countries active
        </span>
      </div>

      {/* Selected country detail — aggregates only. */}
      {selectedCountry && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
          <button className="float-right text-blue-500 hover:text-blue-700" onClick={() => select(null)} aria-label="Close country detail">
            ✕
          </button>
          <p className="font-semibold">{selectedCountry.name}</p>
          <p>
            {selectedCountry.active} active now · {selectedCountry.todaySessions} sessions today
          </p>
        </div>
      )}

      {/* Accessible + no-canvas fallback: the same numbers as a list. */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
              <th className="py-2 pr-3">Country</th>
              <th className="py-2 pr-3">Active now</th>
              <th className="py-2 pr-3">Sessions today</th>
              <th className="py-2">Visitors today</th>
            </tr>
          </thead>
          <tbody>
            {countries.map((country) => (
              <tr
                key={country.iso2}
                className={`cursor-pointer border-b border-gray-100 hover:bg-gray-50 ${selected === country.iso2 ? 'bg-blue-50' : ''}`}
                onClick={() => select(selected === country.iso2 ? null : country.iso2)}
              >
                <td className="py-2 pr-3 font-medium text-gray-800">
                  {country.name || country.iso2}
                  <span className="ml-2 text-xs font-normal text-gray-400">{country.iso2}</span>
                </td>
                <td className="py-2 pr-3">{country.active}</td>
                <td className="py-2 pr-3">{country.todaySessions}</td>
                <td className="py-2">{country.todayVisitors}</td>
              </tr>
            ))}
            {countries.length === 0 && (
              <tr>
                <td colSpan={4} className="py-4 text-center text-gray-500">
                  No recorded activity in this window.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {unmapped.length > 0 && (
        <p className="text-xs text-gray-400">
          {unmapped.length} active countries lack a known centroid and are listed only in the table above.
        </p>
      )}
    </div>
  );
}
