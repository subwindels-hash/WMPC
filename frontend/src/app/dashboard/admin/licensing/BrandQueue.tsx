'use client';
import { Preview, type Revision } from '@/components/licensing/BrandPanel';
import {
  type CaseHeaders,
  field,
  label,
  Loading,
  Notice,
  primary,
  useAction,
  usePages,
  write,
} from '@/components/licensing/shared';
export default function BrandQueue({ headers }: { headers: CaseHeaders }) {
  const path = '/licensing/admin/branding';
  const page = usePages<Revision>(path, headers);
  const action = useAction();
  if (!page.items) return <Loading {...page} />;
  return (
    <section className="space-y-4 my-4">
      <h3 className="font-bold">Enterprise branding review</h3>
      <p>
        Check seller identity, logo rights, every translation and both destinations. Reject misleading claims, redirects
        and requests for credentials. Approval does not publish.
      </p>
      <Notice error={action.error} />
      {!page.items.length && <p>No branding awaiting review.</p>}
      {page.items.map((r) => (
        <form
          key={r.id}
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void action.run(async () => {
              await write(
                `${path}/${r.id}`,
                { action: data.get('action'), reason: data.get('reason') },
                r.version,
                'post',
                undefined,
                headers,
              );
              page.first();
            }, 'Review recorded');
          }}
        >
          <h4 className="font-semibold">
            Seller {r.sellerId} · Product {r.productId} · Revision {r.revision}
          </h4>
          {r.content ? <Preview brand={r.content} /> : <p>No longer eligible for approval.</p>}
          <label className={label}>
            Decision
            <select name="action" required className={field}>
              <option value="">Select decision</option>
              {r.content && <option value="APPROVE">Approve</option>}
              <option value="REJECT">Reject</option>
            </select>
          </label>
          <label className={label}>
            Review reason
            <input name="reason" className={field} required minLength={3} maxLength={500} />
          </label>
          <button disabled={action.busy} className={primary}>
            Record decision
          </button>
        </form>
      ))}
      {page.pager}
    </section>
  );
}
