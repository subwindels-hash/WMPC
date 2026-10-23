import {
  VOICE_ERROR_MESSAGES,
  mapVoiceError,
  voiceSearchLocale,
} from "../src/lib/voiceSearch";

/**
 * The microphone used to be a dead button: it navigated to Search and stopped.
 * These are the mapping rules the sheet relies on to explain a failure instead
 * of silently closing, plus the locale rule that makes the recogniser listen in
 * the shopper's chosen language.
 */
describe("voice search error mapping", () => {
  it("maps the strings the browsers and the native recognisers actually send", () => {
    expect(mapVoiceError("not-allowed")).toBe("permission-denied");
    expect(mapVoiceError("service-not-allowed")).toBe("permission-denied");
    expect(mapVoiceError("no-speech")).toBe("no-speech");
    expect(mapVoiceError("network")).toBe("network");
    expect(mapVoiceError("language-not-supported")).toBe("language-not-supported");
    expect(mapVoiceError("busy")).toBe("busy");
    expect(mapVoiceError("aborted")).toBe("aborted");
  });

  it("is case and whitespace tolerant, and never throws on odd payloads", () => {
    expect(mapVoiceError("  No-Speech ")).toBe("no-speech");
    expect(mapVoiceError("something-new")).toBe("unknown");
    expect(mapVoiceError("")).toBe("unknown");
    expect(mapVoiceError(null)).toBe("unknown");
    expect(mapVoiceError(undefined)).toBe("unknown");
  });

  it("has a human sentence for every code", () => {
    for (const [code, message] of Object.entries(VOICE_ERROR_MESSAGES)) {
      if (code === "aborted") {
        // Cancelling is not a failure — the sheet stays silent.
        expect(message).toBe("");
        continue;
      }
      expect(message.length).toBeGreaterThan(10);
      expect(message).toMatch(/search|microphone|microphone|connection|language/i);
    }
  });
});

describe("voice search locale", () => {
  it("listens in the shopper's saved locale", () => {
    expect(voiceSearchLocale("en-NG")).toBe("en-NG");
    expect(voiceSearchLocale("fr-FR")).toBe("fr-FR");
    expect(voiceSearchLocale("ig")).toBe("ig");
    expect(voiceSearchLocale("pcm")).toBe("pcm");
  });

  it("ignores junk and falls back to a valid BCP-47 tag", () => {
    for (const input of [null, undefined, "", "not a tag", "en NG"]) {
      expect(voiceSearchLocale(input)).toMatch(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);
    }
  });
});
