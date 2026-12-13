import { RatingForm, RatingSummary, type Feedback } from './SupportRatings';
import { useState } from 'react';
import api from '@/lib/api';
import {
  Badge,
  card,
  date,
  deadline,
  Empty,
  field,
  human,
  label,
  Loading,
  Modal,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  useData,
  usePages,
  write,
  type Right,
} from './shared';

type Ticket = { ticketId: string; licenseId: string; status: string; subject: string; createdAt: string };
type Conversation = Ticket & {
  feedback?: Feedback | null;
  orderId: number;
  support: Right;
  responsePolicy?: string;
  description: string;
  nextCursor: string | null;
  replies: {
    id: string;
    author: string;
    message: string;
    createdAt: string;
    attachments: { attachmentId: string; contentType: string }[];
  }[];
};
function Thread({ id, owner, close, refresh }: { id: string; owner: boolean; close: () => void; refresh: () => void }) {
  const path = `/licensing/${owner ? '' : 'vendor/'}tickets/${id}`;
  const [cursors, setCursors] = useState<string[]>([]);
  const page = useData<Conversation>(path + (cursors.length ? '?cursor=' + cursors.at(-1) : ''));
  const t = page.data;
  const action = useAction();
  const active = t?.status === 'OPEN' || t?.status === 'IN_PROGRESS';
  function update() {
    page.reload();
    refresh();
  }
  return (
    <Modal title={t?.subject || 'Technical support'} close={close} busy={action.busy}>
      {!t ? (
        <Loading {...page} />
      ) : (
        <>
          <Badge value={t.status} />
          <p className={muted}>
            Order #{t.orderId} · License {t.licenseId}
            <br />
            Support: {deadline(t.support)} · {t.support.allowed ? 'Available' : 'Unavailable'}
            <br />
            {t.responsePolicy}
          </p>
          <p className="whitespace-pre-wrap text-sm">{t.description}</p>
          {owner && t.feedback && <RatingForm key={t.feedback.rating?.revision ?? 0} path={path + '/rating'} feedback={t.feedback} reload={page.reload} />}
          {t.replies.map((r) => (
            <div
              className={`rounded-xl p-3 text-sm ${r.author === 'VENDOR' ? 'ml-5 bg-orange-50' : 'mr-5 bg-slate-100'}`}
              key={r.id}
            >
              <strong>{human(r.author)}</strong> · {new Date(r.createdAt).toLocaleString()}
              <p className="mt-2 whitespace-pre-wrap">{r.message}</p>
              {r.attachments.map((file, i) => (
                <button
                  disabled={action.busy}
                  className={secondary}
                  key={file.attachmentId}
                  onClick={() =>
                    action.run(async () => {
                      const res = await api.post(
                        `${path}/attachments/${file.attachmentId}/access`,
                        {},
                        { responseType: 'blob' },
                      );
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(res.data);
                      a.download = `support-${file.attachmentId}.${file.contentType.split('/')[1]}`;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                    }, 'Image requested')
                  }
                >
                  Download image {i + 1}
                </button>
              ))}
            </div>
          ))}
          {!!cursors.length && (
            <button className={secondary} onClick={() => setCursors(cursors.slice(0, -1))}>
              Earlier replies
            </button>
          )}
          {t.nextCursor && (
            <button className={secondary} onClick={() => setCursors([...cursors, t.nextCursor!])}>
              More replies
            </button>
          )}
          {active && !t.nextCursor && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form);
                action.run(async () => {
                  const files = f.getAll('files').filter((v): v is File => v instanceof File && v.size > 0);
                  if (files.length > 5 || files.some((v) => v.size > 5 * 1024 * 1024))
                    throw new Error('Select up to five images of 5 MiB each.');
                  const attachmentIds = [];
                  for (const file of files) {
                    const result = await write<{ attachmentId: string }>(
                      path + '/attachments',
                      file,
                      undefined,
                      'post',
                      file.type,
                    );
                    attachmentIds.push(result.attachmentId);
                  }
                  await write(path + '/replies', { message: f.get('message'), attachmentIds });
                  form.reset();
                  update();
                }, 'Reply posted');
              }}
            >
              <label className={label}>
                Reply
                <textarea className={field} name="message" required maxLength={5000} />
              </label>
              <label className={label}>
                Private images · up to 5, 5 MiB each
                <input
                  className={field}
                  name="files"
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/avif"
                />
              </label>
              <button className={primary} disabled={action.busy}>
                Send reply
              </button>
            </form>
          )}
          {!owner && t.status !== 'CLOSED' && (
            <form
              className="space-y-3 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                action.run(async () => {
                  await write(path, Object.fromEntries(new FormData(form)), undefined, 'patch');
                  form.reset();
                  update();
                }, 'Ticket updated');
              }}
            >
              <label className={label}>
                Change status
                <select name="status" required className={field}>
                  <option value="">Select status</option>
                  {['IN_PROGRESS', 'RESOLVED', 'CLOSED']
                    .filter((v) => v !== t.status && !(v === 'RESOLVED' && t.status === 'OPEN'))
                    .map((v) => (
                      <option key={v} value={v}>
                        {human(v)}
                      </option>
                    ))}
                </select>
              </label>
              <label className={label}>
                Reason
                <input name="reason" className={field} required minLength={3} maxLength={500} />
              </label>
              <button className={secondary} disabled={action.busy}>
                Update status
              </button>
            </form>
          )}
          <Notice error={action.error} />
        </>
      )}
    </Modal>
  );
}
export default function Tickets({
  product,
  refresh,
  licenseId,
  allowed,
}: {
  product?: { productId: number; managed?: boolean };
  refresh: () => void;
  licenseId?: string;
  allowed?: boolean;
}) {
  const page = usePages<Ticket>(
    licenseId ? `/licensing/tickets?licenseId=${licenseId}` : `/tickets?productId=${product!.productId}`,
  );
  const [creating, setCreating] = useState(false);
  const create = useAction();
  const [id, setId] = useState('');
  return (
    <>
      <h2 className="text-lg font-bold">Technical support</h2>
      {product?.managed && <RatingSummary productId={product.productId} />}
      {licenseId &&
        (allowed ? (
          <button className={primary} onClick={() => setCreating(true)}>
            Open ticket
          </button>
        ) : (
          <p className={muted}>New technical tickets require active support. Your ticket history is still available.</p>
        ))}
      {creating && (
        <Modal title="Open a technical ticket" close={() => setCreating(false)} busy={create.busy}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              create.run(async () => {
                const result = await write<{ ticketId: string }>('/crm/support-tickets', {
                  category: 'PRODUCT_TECHNICAL',
                  licenseId,
                  ...values,
                });
                setCreating(false);
                page.first();
                setId(result.ticketId);
              }, 'Ticket opened');
            }}
          >
            <label className={label}>
              Subject
              <input className={field} name="subject" required minLength={3} maxLength={200} />
            </label>
            <label className={label}>
              Describe the problem
              <textarea className={field} name="description" required minLength={10} maxLength={5000} />
            </label>
            <p className={muted}>Do not include passwords or license keys. You can attach images in a reply.</p>
            <Notice error={create.error} />
            <button disabled={create.busy} className={primary}>
              Submit ticket
            </button>
          </form>
        </Modal>
      )}
      {!page.items ? (
        <Loading {...page} />
      ) : !page.items.length ? (
        <Empty
          title="No technical tickets"
          text="Product support requests appear here. Platform issues go directly to Windels."
        />
      ) : (
        page.items.map((t) => (
          <button
            key={t.ticketId}
            onClick={() => setId(t.ticketId)}
            className={`${card} flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-slate-50`}
          >
            <span>
              <strong>{t.subject}</strong>
              <br />
              <span className={muted}>{date(t.createdAt)}</span>
            </span>
            <Badge value={t.status} />
          </button>
        ))
      )}
      {page.pager}
      {id && (
        <Thread
          owner={!!licenseId}
          id={id}
          close={() => setId('')}
          refresh={() => {
            page.reload();
            refresh();
          }}
        />
      )}
    </>
  );
}
