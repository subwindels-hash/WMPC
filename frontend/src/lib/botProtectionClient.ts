import type { BotChallenge } from './authProviders';

// ---------------------------------------------------------------------------
// Browser side of reCAPTCHA / Turnstile
//
// The server tells us which single provider (if any) protects a form. This
// module only loads that provider's script and renders its widget — it never
// decides whether verification succeeded. Verification always happens on the
// backend; the token is merely evidence the browser presents.
// ---------------------------------------------------------------------------

type RecaptchaGlobal = {
  ready?: (callback: () => void) => void;
  render?: (container: HTMLElement, options: Record<string, unknown>) => number;
  execute?: (siteKey: string, options?: { action?: string }) => Promise<string>;
  reset?: (widgetId?: number) => void;
};

type TurnstileGlobal = {
  render?: (container: HTMLElement, options: Record<string, unknown>) => string;
  reset?: (widgetId?: string) => void;
};

interface ProviderWindow extends Window {
  grecaptcha?: RecaptchaGlobal;
  turnstile?: TurnstileGlobal;
  __wmpcRecaptchaLoading?: Promise<void>;
  __wmpcTurnstileLoading?: Promise<void>;
}

function providerWindow(): ProviderWindow | null {
  return typeof window === 'undefined' ? null : (window as ProviderWindow);
}

function loadScript(src: string, existing: Promise<void> | undefined, flag: string): Promise<void> {
  const win = providerWindow();
  if (!win) return Promise.reject(new Error('Browser is unavailable'));
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = win.document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('The verification provider could not be loaded'));
    win.document.head.appendChild(script);
  });
  (win as unknown as Record<string, unknown>)[flag] = promise;
  return promise;
}

/** Load the correct script for the resolved provider (idempotent). */
export function loadProviderScript(challenge: BotChallenge): Promise<void> {
  const win = providerWindow();
  if (!win) return Promise.reject(new Error('Browser is unavailable'));
  if (challenge.provider === 'recaptcha') {
    if (win.grecaptcha?.render) return Promise.resolve();
    const src =
      challenge.version === 'v3'
        ? `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(challenge.siteKey)}`
        : 'https://www.google.com/recaptcha/api.js?render=explicit';
    return loadScript(src, win.__wmpcRecaptchaLoading, '__wmpcRecaptchaLoading');
  }
  if (win.turnstile?.render) return Promise.resolve();
  return loadScript(
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    win.__wmpcTurnstileLoading,
    '__wmpcTurnstileLoading',
  );
}

/**
 * Render an interactive widget (reCAPTCHA v2 or Turnstile). Returns a reset
 * function so a failed submit can be retried with a fresh challenge.
 */
export function renderChallengeWidget(
  challenge: BotChallenge,
  container: HTMLElement,
  handlers: { onToken: (token: string) => void; onError: () => void },
): () => void {
  const win = providerWindow();
  if (!win) return () => {};
  if (challenge.provider === 'recaptcha' && challenge.version !== 'v3') {
    if (!win.grecaptcha?.render) {
      handlers.onError();
      return () => {};
    }
    const widgetId = win.grecaptcha.render(container, {
      sitekey: challenge.siteKey,
      callback: handlers.onToken,
      'expired-callback': () => handlers.onToken(''),
      'error-callback': handlers.onError,
    });
    return () => win.grecaptcha?.reset?.(widgetId);
  }
  if (challenge.provider === 'turnstile') {
    if (!win.turnstile?.render) {
      handlers.onError();
      return () => {};
    }
    const widgetId = win.turnstile.render(container, {
      sitekey: challenge.siteKey,
      callback: handlers.onToken,
      'expired-callback': () => handlers.onToken(''),
      'error-callback': handlers.onError,
    });
    return () => win.turnstile?.reset?.(widgetId);
  }
  return () => {};
}

/**
 * reCAPTCHA v3 has no visible widget: a token is minted on demand for the
 * action the form declares. v2/Turnstile need the user to interact, so this
 * returns null and the rendered widget's token is used instead.
 */
export async function executeSilentChallenge(challenge: BotChallenge): Promise<string | null> {
  if (challenge.provider !== 'recaptcha' || challenge.version !== 'v3') return null;
  const win = providerWindow();
  const grecaptcha = win?.grecaptcha;
  if (!grecaptcha?.execute) throw new Error('Verification is not ready yet. Please try again.');
  // reCAPTCHA v3 exposes `execute` before the library is fully initialised; the
  // documented contract is to wait for `ready` first or the call throws.
  if (grecaptcha.ready) {
    await new Promise<void>((resolve) => grecaptcha.ready!(() => resolve()));
  }
  return grecaptcha.execute(challenge.siteKey, { action: challenge.action ?? 'wmpc_auth' });
}
