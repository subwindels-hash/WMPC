import { useCallback, useEffect, useState } from 'react';
import { errorText } from './lib';

/** Load-once-then-refresh data plus a guarded action runner with feedback. */
export function useAction(load: () => Promise<void>) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => load().catch((e) => setError(errorText(e))), [load]);
  useEffect(() => { void refresh(); }, [refresh]);
  const act = async (fn: () => Promise<unknown>, done = 'Saved') => {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); setNotice(done); await refresh(); return true; }
    catch (e) { setError(errorText(e)); return false; }
    finally { setBusy(false); }
  };
  return { error, notice, busy, act };
}
