import { useRef, useState } from 'react';
import ref from './reference.json';
import { BundleError, catalogue, verifyBundle, type Language } from './packages';
import styles from './guide.module.css';

type Verified = Awaited<ReturnType<typeof verifyBundle>>;

function save(name: string, bytes: Blob) {
  const url = URL.createObjectURL(bytes);
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Bundle({ language }: { language: Language }) {
  const selected = useRef<HTMLInputElement>(null);
  const digest = useRef<HTMLInputElement>(null);
  const [bundle, setBundle] = useState<Verified>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function clear() {
    setBundle(undefined);
    setError('');
  }
  const name = bundle?.expected[catalogue[language].id];
  return (
    <details className={styles.verifier}>
      <summary>Verify a local bundle and download packages</summary>
      <p>
        These candidates are not published. If your build owner supplied version {ref.release.version},
        extract the outer ZIP and select all eight files together. Verification runs in this browser. No files
        are uploaded.
      </p>
      <form
        onReset={clear}
        onChange={clear}
        onSubmit={async (event) => {
          event.preventDefault();
          const files = Array.from(selected.current?.files ?? []);
          const pin = digest.current?.value.trim() ?? '';
          clear();
          setBusy(true);
          try {
            setBundle(await verifyBundle(files, pin));
          } catch (e) {
            setError(
              e instanceof BundleError
                ? e.message
                : 'Cannot verify this bundle. Check the files and use a secure browser context.',
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Extracted bundle files
            <input required type="file" ref={selected} multiple />
          </label>
          <label>
            Trusted manifest SHA-256
            <input
              required
              ref={digest}
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={64}
              pattern="[a-fA-F0-9]{64}"
              placeholder="64 hex characters from the build owner"
            />
          </label>
          <p>Use a digest obtained separately from the bundle. A checksum is not a publisher signature.</p>
          <button type="submit" className={styles.primary}>
            {busy ? 'Verifying…' : 'Verify checksums'}
          </button>{' '}
          <button type="reset">Clear files</button>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {bundle && name && (
        <div className={styles.verified}>
          <p role="status">
            All checksums match ·{' '}
            {bundle.rehearsal
              ? 'Source rehearsal — .NET source only, not NuGet.'
              : 'Native candidate bundle.'}{' '}
            Select another language above to change packages.
          </p>
          <button type="button" onClick={() => save(name, bundle.verified.get(name)!)}>
            Save {name}
          </button>
        </div>
      )}
    </details>
  );
}
