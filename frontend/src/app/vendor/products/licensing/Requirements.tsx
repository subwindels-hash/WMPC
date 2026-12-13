import { field, label, muted, secondary } from '@/components/licensing/shared';
import { platforms, resources, versionPattern, type Matrix, type Rule } from '@/components/licensing/Compatibility';

export default function Requirements({
  value,
  set,
  source,
}: {
  value: Matrix;
  set: (value: Matrix) => void;
  source?: string;
}) {
  const rules = value.rules;
  const change = (i: number, rule: Rule) => set({ ...value, rules: rules.map((r, j) => (i === j ? rule : r)) });
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border bg-slate-50 p-4">
      <legend className="px-1 text-sm font-bold">Compatibility & requirements</legend>
      <p className={muted}>
        {source ? `Copied from stable ${source}. ` : ''}These details are fixed when the draft is created. The latest
        published stable version supplies defaults for new releases.
      </p>
      {rules.map((r, i) => (
        <div key={i} className="space-y-2 rounded-lg border bg-white p-3">
          <div className="flex items-center justify-between">
            <strong className="text-xs">Rule {i + 1}</strong>
            <button
              className="text-xs font-semibold text-red-800"
              type="button"
              onClick={() => set({ ...value, rules: rules.filter((_, j) => j !== i) })}
            >
              Remove rule {i + 1}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={label}>
              Platform
              <select
                className={field}
                value={r.kind}
                onChange={(e) => change(i, { kind: e.target.value as Rule['kind'], status: r.status })}
              >
                {Object.entries(platforms).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Result
              <select
                className={field}
                value={r.status}
                onChange={(e) => change(i, { ...r, status: e.target.value as Rule['status'] })}
              >
                <option value="TESTED">Tested</option>
                <option value="UNSUPPORTED">Unsupported</option>
              </select>
            </label>
            {['OS', 'BROWSER', 'DEPENDENCY'].includes(r.kind) && (
              <label className={`${label} sm:col-span-2`}>
                {platforms[r.kind]} name
                <input
                  className={field}
                  required
                  maxLength={80}
                  value={r.name ?? ''}
                  placeholder="e.g. Ubuntu, Firefox or ext-curl"
                  onChange={(e) => change(i, { ...r, name: e.target.value })}
                />
              </label>
            )}
            {(['min', 'before'] as const).map((k) => (
              <label key={k} className={label}>
                {k === 'min' ? 'From (inclusive)' : 'Before (exclusive)'}
                <input
                  className={field}
                  value={r[k] ?? ''}
                  onChange={(e) => change(i, { ...r, [k]: e.target.value || undefined })}
                  pattern={versionPattern}
                  title="Use a numeric version, e.g. 8.2"
                  placeholder="No bound"
                />
              </label>
            ))}
          </div>
          {r.kind === 'DEPENDENCY' && (
            <label className={label}>
              <input
                type="checkbox"
                checked={!!r.optional}
                onChange={(e) => change(i, { ...r, optional: e.target.checked })}
              />{' '}
              Optional dependency
            </label>
          )}
        </div>
      ))}
      <button
        className={secondary}
        type="button"
        disabled={rules.length >= 32}
        onClick={() => set({ ...value, rules: [...rules, { kind: 'PHP', status: 'TESTED' }] })}
      >
        + Add compatibility rule
      </button>
      <p className={muted}>
        Use separate rules for non-overlapping ranges. Leaving both bounds blank means all versions.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(resources) as (keyof typeof resources)[]).map((k) => (
          <label key={k} className={label}>
            {resources[k]}
            <input
              type="number"
              className={field}
              min={1}
              max={k === 'cores' ? 4096 : 2147483647}
              placeholder="Minimum"
              value={value[k] ?? ''}
              onChange={(e) => set({ ...value, [k]: e.target.value ? Number(e.target.value) : undefined })}
            />
          </label>
        ))}
        <label className={label}>
          Last tested
          <input
            className={field}
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            value={value.testedOn ?? ''}
            onChange={(e) => set({ ...value, testedOn: e.target.value || undefined })}
          />
        </label>
      </div>
      <label className={label}>
        Other system requirements
        <textarea
          className={field}
          maxLength={600}
          placeholder="Architecture, runtime or hosting requirements"
          value={value.notes ?? ''}
          onChange={(e) => set({ ...value, notes: e.target.value || undefined })}
        />
      </label>
    </fieldset>
  );
}
