// ============================================================
// Voice media transport (WebRTC) — capability shim.
//
// The call screens run the full signaling + lifecycle against the platform
// contract whether or not a WebRTC native module is linked. `react-native-webrtc`
// is loaded lazily: development builds that include it get real peer-to-peer
// audio; Expo Go and JS-only test environments get `null` back and the voice
// screen degrades to signaling mode with an explicit banner — never a crash.
// ============================================================

export interface VoiceSdp {
  type?: string;
  sdp?: string;
  [key: string]: unknown;
}

export interface VoiceIceCandidate {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  [key: string]: unknown;
}

export interface VoiceMediaTransport {
  /** Local capture + peer connection; resolves once the local stream is live. */
  start(): Promise<void>;
  createOffer(): Promise<VoiceSdp>;
  createAnswer(): Promise<VoiceSdp>;
  setRemoteDescription(description: VoiceSdp): Promise<void>;
  addIceCandidate(candidate: VoiceIceCandidate): Promise<void>;
  /** Remote audio currently flowing (for the connected indicator). */
  hasRemoteStream(): boolean;
  setMuted(muted: boolean): void;
  stop(): void;
}

type WebRtcModule = {
  RTCPeerConnection: new (config: unknown) => {
    createOffer(): Promise<VoiceSdp>;
    createAnswer(): Promise<VoiceSdp>;
    setLocalDescription(description: VoiceSdp): Promise<void>;
    setRemoteDescription(description: VoiceSdp): Promise<void>;
    addIceCandidate(candidate: VoiceIceCandidate): Promise<void>;
    close(): void;
    onicecandidate: ((event: { candidate: VoiceIceCandidate | null }) => void) | null;
    ontrack: ((event: { streams: unknown[] }) => void) | null;
    localDescription: VoiceSdp | null;
    remoteDescription: VoiceSdp | null;
  };
  mediaDevices: {
    getUserMedia(constraints: unknown): Promise<{ getTracks(): unknown[]; getAudioTracks(): { enabled: boolean }[] }>;
  };
};

let cachedModule: WebRtcModule | null | undefined;

export function isVoiceMediaAvailable(): boolean {
  return loadWebRtc() !== null;
}

function loadWebRtc(): WebRtcModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    // Lazy require so JS-only bundles (jest, Expo Go) never evaluate the
    // native module's entry point.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cachedModule = require("react-native-webrtc") as WebRtcModule;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

const RTC_CONFIG = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

/**
 * Create a media transport, or `null` when no WebRTC native module is linked.
 * The caller keeps signaling alive either way.
 */
export function createVoiceMedia(handlers: {
  onIceCandidate: (candidate: VoiceIceCandidate) => void;
  onRemoteStream: () => void;
}): VoiceMediaTransport | null {
  const mod = loadWebRtc();
  if (!mod) return null;
  const pc = new mod.RTCPeerConnection(RTC_CONFIG);
  let localStream: { getTracks(): unknown[]; getAudioTracks(): { enabled: boolean }[] } | null = null;
  let remoteStream = false;
  let muted = false;

  pc.onicecandidate = (event) => {
    if (event.candidate) handlers.onIceCandidate(event.candidate);
  };
  pc.ontrack = () => {
    remoteStream = true;
    handlers.onRemoteStream();
  };

  return {
    async start() {
      localStream = await mod.mediaDevices.getUserMedia({ audio: true, video: false });
      for (const track of localStream.getTracks()) {
        (pc as unknown as { addTrack(track: unknown): void }).addTrack(track);
      }
    },
    async createOffer() {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      return pc.localDescription ?? offer;
    },
    async createAnswer() {
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      return pc.localDescription ?? answer;
    },
    async setRemoteDescription(description) {
      await pc.setRemoteDescription(description);
    },
    async addIceCandidate(candidate) {
      await pc.addIceCandidate(candidate);
    },
    hasRemoteStream() {
      return remoteStream;
    },
    setMuted(next) {
      muted = next;
      for (const track of localStream?.getAudioTracks() ?? []) track.enabled = !muted;
    },
    stop() {
      try {
        for (const track of localStream?.getTracks() ?? []) (track as { stop?: () => void }).stop?.();
        pc.close();
      } catch {
        // Closing an already-closed peer connection is fine.
      }
    },
  };
}
