import * as Localization from "expo-localization";

/**
 * Voice search — one implementation for the app and the web build.
 *
 * `expo-speech-recognition` ships a native module (Android `SpeechRecognizer`,
 * iOS `SFSpeechRecognizer`) *and* a web implementation that drives the
 * browser's `SpeechRecognition`. Using it means the microphone behaves the
 * same in the installed app and on wmpc web, instead of the web-only shim the
 * button used to have.
 *
 * The package is loaded lazily: in Jest (and on any platform where the native
 * module is not linked, e.g. Expo Go) nothing is touched until someone
 * actually taps the microphone, and the failure is reported as "unsupported"
 * rather than crashing the search screen.
 */

export type VoiceErrorCode =
  | "unsupported"
  | "permission-denied"
  | "no-speech"
  | "network"
  | "language-not-supported"
  | "busy"
  | "aborted"
  | "unknown";

export const VOICE_ERROR_MESSAGES: Record<VoiceErrorCode, string> = {
  unsupported:
    "Voice search isn't available on this device. Type your search instead.",
  "permission-denied":
    "WMPC needs microphone access for voice search. Allow the microphone in your settings, or type your search.",
  "no-speech": "We didn't catch that. Tap the microphone and try again.",
  network:
    "Voice search needs a connection. Check your network and try again.",
  "language-not-supported":
    "Voice search doesn't support this language yet. You can still type your search.",
  busy: "Voice search is already listening. Give it a moment.",
  aborted: "",
  unknown: "Voice search stopped unexpectedly. Please try again.",
};

/** Recogniser error strings (web and native spell these differently). */
const ERROR_ALIASES: Record<string, VoiceErrorCode> = {
  "not-allowed": "permission-denied",
  "service-not-allowed": "permission-denied",
  "permission-denied": "permission-denied",
  "insufficient-permissions": "permission-denied",
  "no-speech": "no-speech",
  "speech-timeout": "no-speech",
  network: "network",
  "language-not-supported": "language-not-supported",
  busy: "busy",
  "recognizer-busy": "busy",
  aborted: "aborted",
  "audio-capture": "unknown",
  "client": "unknown",
  "server": "unknown",
};

export function mapVoiceError(code?: string | null): VoiceErrorCode {
  if (!code) return "unknown";
  return ERROR_ALIASES[code.trim().toLowerCase()] ?? "unknown";
}

type PermissionResponse = { granted?: boolean; canAskAgain?: boolean };

type SpeechModule = {
  start: (options: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  isRecognitionAvailable?: () => boolean;
  requestPermissionsAsync?: () => Promise<PermissionResponse>;
  requestMicrophonePermissionsAsync?: () => Promise<PermissionResponse>;
};

type SpeechPackage = {
  ExpoSpeechRecognitionModule: SpeechModule;
  addSpeechRecognitionListener: (
    event: string,
    listener: (payload: Record<string, unknown>) => void,
  ) => { remove?: () => void } | undefined;
};

let cached: SpeechPackage | null | undefined;

function speech(): SpeechPackage | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cached = require("expo-speech-recognition") as SpeechPackage;
  } catch {
    cached = null;
  }
  return cached;
}

/** True when the current platform can actually listen (mic + recogniser). */
export function isVoiceSearchAvailable(): boolean {
  const pack = speech();
  if (!pack?.ExpoSpeechRecognitionModule) return false;
  try {
    return pack.ExpoSpeechRecognitionModule.isRecognitionAvailable
      ? pack.ExpoSpeechRecognitionModule.isRecognitionAvailable()
      : true;
  } catch {
    return false;
  }
}

/**
 * BCP-47 tag for the recogniser. The shopper's saved locale wins (so an
 * Igbo/French/etc. preference is honoured); the device locale is the fallback.
 */
export function voiceSearchLocale(preferred?: string | null): string {
  if (preferred && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(preferred)) {
    return preferred;
  }
  try {
    const tag = Localization.getLocales?.()[0]?.languageTag;
    if (tag) return tag;
  } catch {
    /* device locale is unavailable in Jest and some web browsers */
  }
  return "en-US";
}

export type VoiceSession = {
  /** Finish listening and deliver the final transcript. */
  stop: () => void;
  /** Stop immediately and discard the utterance. */
  abort: () => void;
};

export type VoiceHandlers = {
  onStart?: () => void;
  onTranscript?: (text: string, isFinal: boolean) => void;
  onError?: (code: VoiceErrorCode, message: string) => void;
  /** Fired once, after the recogniser has closed for any reason. */
  onEnd?: () => void;
};

const inert: VoiceSession = { stop: () => undefined, abort: () => undefined };

function transcriptOf(payload: Record<string, unknown> | null): string {
  const results = payload?.results;
  if (!Array.isArray(results)) return "";
  return results
    .map((entry) => {
      if (typeof entry === "string") return entry;
      const transcript = (entry as { transcript?: unknown })?.transcript;
      return typeof transcript === "string" ? transcript : "";
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function startVoiceSearch(
  handlers: VoiceHandlers = {},
  preferredLocale?: string | null,
): Promise<VoiceSession> {
  const pack = speech();
  const mod = pack?.ExpoSpeechRecognitionModule;

  if (!pack || !mod) {
    handlers.onError?.("unsupported", VOICE_ERROR_MESSAGES.unsupported);
    handlers.onEnd?.();
    return inert;
  }

  // Ask before listening: on Android the prompt has to be answered before the
  // recogniser opens its mic stream, otherwise the first utterance is lost.
  try {
    const speechPermission = await mod.requestPermissionsAsync?.();
    if (speechPermission && speechPermission.granted === false) {
      handlers.onError?.("permission-denied", VOICE_ERROR_MESSAGES["permission-denied"]);
      handlers.onEnd?.();
      return inert;
    }
    const micPermission = await mod.requestMicrophonePermissionsAsync?.();
    if (micPermission && micPermission.granted === false) {
      handlers.onError?.("permission-denied", VOICE_ERROR_MESSAGES["permission-denied"]);
      handlers.onEnd?.();
      return inert;
    }
  } catch {
    // Permission plugins are best-effort (web grants implicitly); let start()
    // surface a real failure below.
  }

  const subscriptions: { remove?: () => void }[] = [];
  let closed = false;

  const cleanup = () => {
    for (const subscription of subscriptions.splice(0)) {
      try {
        subscription.remove?.();
      } catch {
        /* already removed */
      }
    }
  };

  const subscribe = (event: string, listener: (payload: Record<string, unknown>) => void) => {
    try {
      const subscription = pack.addSpeechRecognitionListener(event, listener);
      if (subscription) subscriptions.push(subscription);
    } catch {
      /* an unsupported event must not stop listening */
    }
  };

  subscribe("start", () => handlers.onStart?.());
  subscribe("result", (payload) => {
    const text = transcriptOf(payload);
    if (text) handlers.onTranscript?.(text, Boolean(payload.isFinal));
  });
  subscribe("error", (payload) => {
    const code = mapVoiceError(
      typeof payload.error === "string" ? payload.error : typeof payload.message === "string" ? payload.message : null,
    );
    if (code === "aborted") return; // the shopper cancelled — not a failure
    handlers.onError?.(code, VOICE_ERROR_MESSAGES[code]);
  });
  subscribe("end", () => {
    if (closed) return;
    closed = true;
    cleanup();
    handlers.onEnd?.();
  });

  try {
    mod.start({
      lang: voiceSearchLocale(preferredLocale),
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
    });
  } catch (error) {
    closed = true;
    cleanup();
    const code = mapVoiceError((error as { code?: string })?.code ?? null);
    handlers.onError?.(code, VOICE_ERROR_MESSAGES[code]);
    handlers.onEnd?.();
    return inert;
  }

  return {
    stop: () => {
      try {
        mod.stop();
      } catch {
        /* already stopped */
      }
    },
    abort: () => {
      closed = true;
      cleanup();
      try {
        mod.abort();
      } catch {
        /* already stopped */
      }
    },
  };
}
