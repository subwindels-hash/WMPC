import { Share } from 'react-native';
import { WEB_BASE_URL } from '../constants/config';

// ============================================================
// Customer Marketplace Experience §34 — Share WMPC (mobile).
//
// The shared link is built from the CONFIGURED web base URL, never a
// hard-coded app-store or marketplace URL, so a tenant on their own
// domain shares their own domain.
// ============================================================

/** Absolute WMPC URL for a path. Pure (unit-tested). */
export function shareUrl(path = '/', base: string = WEB_BASE_URL): string {
  if (/^https?:\/\//i.test(path)) return path;
  const trimmedBase = base.replace(/\/+$/, '');
  const trimmedPath = path.startsWith('/') ? path : `/${path}`;
  return `${trimmedBase}${trimmedPath}`;
}

/**
 * Opens the OS share sheet. Resolves to whether the user actually shared;
 * a dismissal is a normal outcome, not an error.
 */
export async function shareWmpc(options: { path?: string; title?: string; message?: string } = {}): Promise<boolean> {
  const url = shareUrl(options.path ?? '/');
  try {
    const result = await Share.share({
      title: options.title ?? 'WMPC',
      message: options.message ? `${options.message} ${url}` : url,
      url,
    });
    return result.action === Share.sharedAction;
  } catch {
    return false;
  }
}
