import { field, label, muted } from './shared';
import type { LegalPolicy } from './terms';

const commercial = {
  PROHIBITED: 'Personal use only',
  OWN_BUSINESS: 'Use in your own business',
  CLIENT_WORK: 'Business and client work',
};
const distribution = {
  PROHIBITED: 'No redistribution',
  EMBEDDED_ONLY: 'Only embedded in a finished client project',
};
const transfers = {
  PROHIBITED: 'No transfer',
  ONE_GIFT_AFTER_30_DAYS: 'One gift after 30 days, subject to eligibility and Windels approval',
};
export function PolicySummary({ policy }: { policy?: LegalPolicy | null }) {
  if (!policy) return null;
  const rows = [
    ['Commercial use', commercial[policy.commercialUse]],
    ['Redistribution', distribution[policy.redistribution]],
    ['Resale', 'No resale'],
    ['Ownership transfer', transfers[policy.transfer]],
    [
      'Enterprise use',
      policy.enterprise === 'NAMED_MEMBERS' ? 'Named organization members under an agreement' : 'Not included',
    ],
  ];
  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 [overflow-wrap:anywhere]">
      <h4 className="font-bold">Usage permissions</h4>
      <dl className="divide-y divide-slate-100">
        {rows.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-3 py-1.5">
            <dt className="text-slate-600">{name}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <h4 className="font-semibold">Termination conditions</h4>
      <p className="whitespace-pre-wrap">{policy.termination}</p>
      <p>
        {policy.noticeDays} days’ notice, including {policy.cureDays} days to correct the issue. Contact Windels
        support to dispute a decision.
      </p>
      <p className={muted}>Revision summary: {policy.changeSummary}</p>
    </section>
  );
}
export function PolicyFields({ policy, type }: { policy?: LegalPolicy; type: string }) {
  return (
    <fieldset className="space-y-3 rounded-xl border p-4">
      <legend className="font-bold">Usage permissions and termination</legend>
      <p className={muted}>
        These clauses are part of the purchase agreement. Resale is prohibited. Keep the written terms consistent.
        Independent review is required before publishing.
      </p>
      <label className={label}>
        Commercial use
        <select className={field} name="commercialUse" required defaultValue={policy?.commercialUse ?? ''}>
          <option value="">Choose permitted use</option>
          {Object.entries(commercial).map(([key, text]) => (
            <option key={key} value={key} disabled={type === 'ENTERPRISE' && key === 'PROHIBITED'}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Redistribution
        <select className={field} name="redistribution" required defaultValue={policy?.redistribution ?? ''}>
          <option value="">Choose redistribution rights</option>
          {Object.entries(distribution).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </label>
      {type === 'SINGLE_SITE' ? (
        <label className={label}>
          Ownership transfer
          <select className={field} name="transfer" required defaultValue={policy?.transfer ?? ''}>
            <option value="">Choose a transfer rule</option>
            {Object.entries(transfers).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className={muted}>Ownership transfers are prohibited for this plan type.</p>
      )}
      <p className={muted}>
        {type === 'ENTERPRISE'
          ? 'Named organization members only. Requires a negotiated agreement.'
          : 'Enterprise use is not included.'}
      </p>
      <label className={label}>
        Grounds for termination
        <textarea
          className={field}
          name="termination"
          defaultValue={policy?.termination}
          required
          minLength={10}
          maxLength={1500}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Notice period (days)
          <input
            className={field}
            type="number"
            name="noticeDays"
            min={1}
            max={365}
            required
            defaultValue={policy?.noticeDays}
          />
        </label>
        <label className={label}>
          Time to correct (days)
          <input
            className={field}
            type="number"
            name="cureDays"
            min={1}
            max={365}
            required
            defaultValue={policy?.cureDays}
          />
        </label>
      </div>
      <label className={label}>
        What changed in this revision?
        <textarea className={field} name="changeSummary" required minLength={5} maxLength={500} />
      </label>
    </fieldset>
  );
}
export function policyFromForm(data: FormData, type: string) {
  return {
    version: 1,
    commercialUse: data.get('commercialUse'),
    redistribution: data.get('redistribution'),
    resale: 'PROHIBITED',
    transfer: type === 'SINGLE_SITE' ? data.get('transfer') : 'PROHIBITED',
    enterprise: type === 'ENTERPRISE' ? 'NAMED_MEMBERS' : 'NOT_INCLUDED',
    termination: data.get('termination'),
    noticeDays: Number(data.get('noticeDays')),
    cureDays: Number(data.get('cureDays')),
    changeSummary: data.get('changeSummary'),
  };
}
