'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPublicAuthProviders, type BotChallenge, type ProtectedForm } from '@/lib/authProviders';
import { executeSilentChallenge, loadProviderScript, renderChallengeWidget } from '@/lib/botProtectionClient';

// ---------------------------------------------------------------------------
// Bot protection widget
//
// Renders at most ONE challenge per form. The provider is chosen by the
// backend (`GET /auth/providers`), which applies the documented precedence
// (reCAPTCHA before Turnstile), so the two can never appear together — not even
// if both are enabled.
//
// If the backend has no provider enabled for this form, this component renders
// nothing at all and `getToken()` resolves to `undefined`, leaving the form
// exactly as it was before the feature existed.
// ---------------------------------------------------------------------------

export interface BotChallengeController {
  challenge: BotChallenge | null;
  containerRef: React.RefObject<HTMLDivElement>;
  /** Resolves to the token, or `undefined` when this form is not protected. */
  getToken: () => Promise<string | undefined>;
  reset: () => void;
  error: string | null;
  ready: boolean;
}

export function useBotChallenge(form: ProtectedForm): BotChallengeController {
  const [challenge, setChallenge] = useState<BotChallenge | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const resetWidget = useRef<(() => void) | null>(null);
  const interactive = Boolean(challenge && (challenge.provider === 'turnstile' || challenge.version !== 'v3'));

  useEffect(() => {
    let active = true;
    getPublicAuthProviders()
      .then((config) => {
        if (!active) return;
        setChallenge(config.botProtection.forms[form] ?? null);
      })
      .catch(() => {
        // No config ⇒ no widget. The server still enforces its own setting.
      });
    return () => {
      active = false;
    };
  }, [form]);

  useEffect(() => {
    if (!challenge) return;
    let active = true;
    setScriptReady(false);
    loadProviderScript(challenge)
      .then(() => {
        if (active) setScriptReady(true);
      })
      .catch(() => {
        if (active) setError('Verification could not be loaded. Please refresh the page.');
      });
    return () => {
      active = false;
    };
  }, [challenge]);

  useEffect(() => {
    if (!challenge || !scriptReady || !interactive) return;
    const container = containerRef.current;
    if (!container) return;
    resetWidget.current = renderChallengeWidget(challenge, container, {
      onToken: (value) => {
        setToken(value || null);
        if (value) setError(null);
      },
      onError: () => setError('Verification failed. Please try again.'),
    });
    return () => {
      resetWidget.current?.();
      resetWidget.current = null;
    };
  }, [challenge, scriptReady, interactive]);

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!challenge) return undefined;
    if (challenge.provider === 'recaptcha' && challenge.version === 'v3') {
      const silent = await executeSilentChallenge(challenge);
      if (!silent) throw new Error('Verification is not ready yet. Please try again.');
      return silent;
    }
    if (!token) throw new Error('Please complete the verification challenge before continuing.');
    return token;
  }, [challenge, token]);

  const reset = useCallback(() => {
    setToken(null);
    resetWidget.current?.();
  }, []);

  return { challenge, containerRef, getToken, reset, error, ready: scriptReady };
}

export default function BotProtection({ controller }: { controller: BotChallengeController }) {
  const { challenge, containerRef, error } = controller;
  if (!challenge) return null;
  const invisible = challenge.provider === 'recaptcha' && challenge.version === 'v3';
  return (
    <div className="mt-2" data-testid="bot-protection" data-provider={challenge.provider}>
      {invisible ? (
        <p className="text-[11px] text-gray-500">
          This form is protected by reCAPTCHA. Verification runs automatically when you continue.
        </p>
      ) : (
        <div ref={containerRef} data-testid={`${challenge.provider}-widget`} />
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
