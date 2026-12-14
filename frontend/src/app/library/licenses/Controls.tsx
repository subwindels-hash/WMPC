import { useEffect, useState } from 'react';
import api from '@/lib/api';
import {
  field,
  label,
  Modal,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  write,
  human,
} from '@/components/licensing/shared';

// Never put a secret in Redux, storage, URLs or the general purpose page loader.
function useExpiry(expires: number, close: () => void) {
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(close, Math.max(0, expires - Date.now()));
    function hide() {
      if (document.hidden) close();
    }
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', close);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', close);
    };
  }, [expires, close]);
}
function Secret({ value }: { value: string }) {
  const copy = useAction();
  return (
    <>
      <code className="block select-all rounded-lg bg-slate-100 p-3 text-sm">{value}</code>
      <button
        className={secondary}
        disabled={copy.busy}
        onClick={() => copy.run(() => navigator.clipboard.writeText(value), 'Copied to clipboard')}
      >
        Copy
      </button>
      <Notice error={copy.error} />
    </>
  );
}
function IdentityFields() {
  return (
    <>
      <label className={label}>
        Account password
        <input
          className={field}
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={256}
        />
      </label>
      <label className={label}>
        Authenticator code (if enabled)
        <input name="totp" className={field} autoComplete="one-time-code" minLength={6} maxLength={10} />
      </label>
    </>
  );
}
export function ReplaceKey({
  path,
  licenseId,
  revision,
  used,
  close,
  refresh,
}: {
  path: string;
  licenseId: string;
  revision: number;
  used: number;
  close: () => void;
  refresh: () => void;
}) {
  const action = useAction();
  const [confirmed, setConfirmed] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <Modal title="Replace compromised key" close={close} busy={action.busy}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirmed) return;
          const form = e.currentTarget;
          const fields = new FormData(form);
          form.reset();
          setConfirmed(false);
          action.run(async () => {
            const grant = await api.post('/account-security/step-up', {
              purpose: 'ROTATE_LICENSE_KEY',
              licenseId,
              password: fields.get('password'),
              totpCode: fields.get('totp') || undefined,
            });
            if (!form.isConnected || document.hidden) throw new Error('Return to My Licenses and confirm again.');
            await api.post(
              path + '/rotate',
              { confirmDisconnect: true },
              {
                headers: {
                  'X-Step-Up-Token': grant.data.data.token,
                  'If-Match': `"${revision}"`,
                  'Idempotency-Key': requestId,
                },
              },
            );
            close();
            refresh();
          }, 'Key replaced. Use Reveal key to view the new key, then pair your installations again.');
        }}
      >
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          The old key will stop working. This disconnects all active installations ({used}), cancels pending pairings
          and invalidates unused download links.
        </p>
        <p className={muted}>
          Your purchase, coverage and remaining downloads stay the same. Replacement is limited to once every 24 hours.
          Already downloaded files cannot be recalled.
        </p>
        <IdentityFields />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />I
          understand that I must pair every installation again.
        </label>
        <Notice error={action.error} />
        <button className={primary} disabled={!confirmed || action.busy}>
          Replace key and disconnect all
        </button>
      </form>
    </Modal>
  );
}
export function Reveal({ path, close }: { path: string; close: () => void }) {
  const [secret, setSecret] = useState<{ key: string; expires: number }>();
  const auth = useAction();
  useExpiry(secret?.expires ?? 0, close);
  return (
    <Modal title="Reveal license key" close={close}>
      {secret ? (
        <>
          <p className={muted}>
            This view closes after 30 seconds or when you leave this tab. Clear your clipboard after use.
          </p>
          <Secret value={secret.key} />
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            form.reset();
            auth.run(async () => {
              const grant = await api.post('/account-security/step-up', {
                password: f.get('password'),
                totpCode: f.get('totp') || undefined,
                purpose: 'REVEAL_LICENSE_KEY',
              });
              if (!form.isConnected || document.hidden) return;
              const res = await api.post(
                path + '/reveal',
                {},
                { headers: { 'X-Step-Up-Token': grant.data.data.token } },
              );
              if (form.isConnected && !document.hidden)
                setSecret({ key: res.data.data.key, expires: Date.now() + 30000 });
            }, 'Identity checked');
          }}
        >
          <p className={muted}>Confirm your account credentials. Never share your key in a support ticket.</p>
          <IdentityFields />
          <Notice error={auth.error} />
          <button className={primary} disabled={auth.busy}>
            Confirm identity
          </button>
        </form>
      )}
    </Modal>
  );
}
type Challenge = {
  tenantId: number;
  productId: number;
  installationId: string;
  pairingId: string;
  challenge: string;
  canonicalTarget: string;
  replacement?: { activationId: string; environment: string };
  expiresAt: string;
};
export function Pair({
  path,
  productId,
  environments,
  site,
  replacement,
  close,
}: {
  path: string;
  productId: number;
  environments: string[];
  site: boolean;
  replacement?: { activationId: string; target: string; environment: string; installationId: string };
  close: () => void;
}) {
  const action = useAction();
  const [grant, setGrant] = useState<Challenge>();
  useExpiry(grant ? Date.parse(grant.expiresAt) : 0, close);
  return (
    <Modal title={replacement ? 'Pair replacement' : 'Pair an installation'} close={close} busy={action.busy}>
      {grant ? (
        <>
          <p>
            Return this response only to your installation at <strong>{grant.canonicalTarget}</strong>. It must sign the
            activation before {new Date(grant.expiresAt).toLocaleTimeString()}. Pairing alone does not activate it.
          </p>
          {grant.replacement && <p className={muted}>Replacement environment: {human(grant.replacement.environment)}</p>}
          <Secret value={JSON.stringify(grant)} />
          <button className={primary} onClick={close}>
            Refresh installations
          </button>
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            action.run(async () => {
              const data = await write<Challenge>(path + '/pairings', {
                productId,
                key: f.get('key'),
                ...(replacement ? { replacesActivationId: replacement.activationId } : {}),
                installationId: f.get('installationId'),
                publicKey: f.get('publicKey'),
                environment: f.get('environment'),
                host: f.get('host') || undefined,
                installedVersion: f.get('version') || undefined,
              });
              form.reset();
              if (replacement && (data.replacement?.activationId !== replacement.activationId || data.replacement.environment !== f.get('environment'))) {
                throw new Error('Replacement approval did not match. Refresh installations.');
              }
              if (form.isConnected && !document.hidden) setGrant(data);
            }, 'Pairing created');
          }}
        >
          {replacement && (
            <div className="space-y-1 rounded-lg bg-slate-100 p-3 text-sm">
              <strong>Replacing {replacement.target} · {human(replacement.environment)}</strong>
              <p className="break-all">Released installation: {replacement.installationId}</p>
              <p>Use a fresh descriptor from the destination. Confirm the new host and environment, especially when moving from staging to production.</p>
            </div>
          )}
          <p className={muted}>
            Use the installation ID and Ed25519 public key displayed by your software. Never enter a private key. All
            environments consume a slot.
          </p>
          <label className={label}>
            License key
            <input className={field} type="password" name="key" autoComplete="off" required />
          </label>
          <label className={label}>
            Installation ID (UUID)
            <input className={field} name="installationId" required />
          </label>
          <label className={label}>
            Public key (base64url)
            <input className={field} name="publicKey" required minLength={43} maxLength={43} />
          </label>
          <label className={label}>
            Environment
            <select name="environment" className={field} required defaultValue={replacement ? '' : environments[0]}>
              {replacement && <option value="" disabled>Choose the destination environment</option>}
              {environments.map((v) => (
                <option key={v} value={v}>
                  {human(v)}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Hostname {site ? '' : '(optional for devices)'}
            <input name="host" className={field} required={site} placeholder="app.example.com" />
          </label>
          <label className={label}>
            Installed version (optional)
            <input className={field} name="version" maxLength={80} />
          </label>
          <label className={label}>
            <input type="checkbox" required /> I recognize this installation and authorize this target.
          </label>
          <Notice error={action.error} />
          <button className={primary} disabled={action.busy}>
            Create pairing
          </button>
        </form>
      )}
    </Modal>
  );
}
