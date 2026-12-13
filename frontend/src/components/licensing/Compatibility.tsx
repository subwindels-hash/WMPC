'use client';
import { useState } from 'react';
import { field, label, muted, secondary } from './shared';

export const platforms = {
  PHP: 'PHP',
  WORDPRESS: 'WordPress',
  OS: 'Operating system',
  BROWSER: 'Browser',
  DEPENDENCY: 'Dependency',
};
export const resources = { memoryMiB: 'Memory (MiB)', storageMiB: 'Free storage (MiB)', cores: 'CPU cores' };
export type Rule = {
  kind: keyof typeof platforms;
  name?: string;
  min?: string;
  before?: string;
  status: 'TESTED' | 'UNSUPPORTED';
  optional?: boolean;
};
export type Matrix = {
  rules: Rule[];
  memoryMiB?: number;
  storageMiB?: number;
  cores?: number;
  testedOn?: string;
  notes?: string;
};
export const versionPattern = '(?:0|[1-9][0-9]{0,8})(?:\\.(?:0|[1-9][0-9]{0,8})){0,3}';
function compare(a: string, b: string) {
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
export function matchVersion(rules: Rule[], value: string) {
  if (!value) return 'Unknown';
  if (!new RegExp(`^${versionPattern}$`).test(value)) return 'Enter a numeric version';
  const rule = rules.find((r) => (!r.min || compare(value, r.min) >= 0) && (!r.before || compare(value, r.before) < 0));
  return !rule ? 'Unknown' : rule.status === 'TESTED' ? 'Tested' : 'Unsupported';
}
function Range({ rule: r }: { rule: Rule }) {
  return (
    <span className={r.status === 'TESTED' ? 'text-emerald-800' : 'text-red-800'}>
      {r.status === 'TESTED' ? 'Tested' : 'Unsupported'} · {r.min ? `≥ ${r.min}` : ''}
      {r.min && r.before ? ' and ' : ''}
      {r.before ? `< ${r.before}` : ''}
      {!r.before && !r.min ? 'All versions' : ''}
    </span>
  );
}
function LocalCheck({ title, minimum, rules }: { title: string; minimum?: number; rules?: Rule[] }) {
  const [value, setValue] = useState('');
  const dependency = rules?.[0]?.kind === 'DEPENDENCY';
  const [missing, setMissing] = useState(false);
  const result = missing
    ? rules?.[0].optional
      ? 'Optional · not installed'
      : 'Missing dependency'
    : rules
      ? matchVersion(rules, value)
      : !value
        ? 'Unknown'
        : !/^\d+$/.test(value)
          ? 'Enter a whole number'
          : Number(value) >= minimum!
            ? 'Meets minimum'
            : 'Below minimum';
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {dependency && (
        <label className="text-xs">
          <input type="checkbox" checked={missing} onChange={(e) => setMissing(e.target.checked)} /> Not installed
        </label>
      )}
      {!missing && (
        <input
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          aria-label={`Your ${title}`}
          className={`${field} max-w-36`}
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value.trim())}
          placeholder={rules ? 'Your version' : 'Your value'}
          maxLength={39}
        />
      )}
      <span className="text-xs font-semibold" aria-live="polite">
        {result}
      </span>
    </div>
  );
}
export default function Compatibility({
  matrix,
  version,
  preview = false,
}: {
  matrix?: Matrix | null;
  version: string;
  preview?: boolean;
}) {
  const [checking, setChecking] = useState(false);
  if (!matrix) return <p className={muted}>System requirements for {version} have not been provided.</p>;
  const groups = new Map<string, Rule[]>();
  for (const rule of matrix.rules) {
    const key = `${rule.kind}:${rule.name?.toLowerCase() ?? ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(rule);
  }
  const minimums = (Object.keys(resources) as (keyof typeof resources)[]).filter((k) => matrix[k] !== undefined);
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800">
      <summary className="cursor-pointer font-semibold">Compatibility & requirements · {version}</summary>
      <div className="mt-3 space-y-3">
        <p className={muted}>
          Seller reported{matrix.testedOn ? ` · Tested ${matrix.testedOn}` : ''}. Unlisted versions and platforms are
          unknown.
        </p>
        {!preview && (groups.size > 0 || minimums.length > 0) && (
          <>
            <button type="button" className={secondary} aria-expanded={checking} onClick={() => setChecking(!checking)}>
              {checking ? 'Clear & close check' : 'Check my setup'}
            </button>
            {checking && (
              <p className={muted}>
                Enter only the values you want to compare. Nothing is detected, saved or sent to Windels. A match is not
                a guarantee.
              </p>
            )}
          </>
        )}
        <dl className="divide-y">
          {Array.from(groups, ([key, rules]) => {
            const first = rules[0];
            const title = platforms[first.kind] + (first.name ? ` · ${first.name}` : '');
            return (
              <div key={key} className="py-2">
                <dt className={label}>
                  {title}
                  {first.kind === 'DEPENDENCY' ? (first.optional ? ' (optional)' : ' (required)') : ''}
                </dt>
                <dd>
                  {rules.map((r, i) => (
                    <div key={i}>
                      <Range rule={r} />
                    </div>
                  ))}
                  {checking && <LocalCheck title={title} rules={rules} />}
                </dd>
              </div>
            );
          })}
          {minimums.map((k) => (
            <div key={k} className="py-2">
              <dt className={label}>{resources[k]}</dt>
              <dd>
                Minimum: {matrix[k]}
                {checking && <LocalCheck title={resources[k]} minimum={matrix[k]} />}
              </dd>
            </div>
          ))}
        </dl>
        {matrix.notes && <p className="whitespace-pre-wrap">{matrix.notes}</p>}
      </div>
    </details>
  );
}
