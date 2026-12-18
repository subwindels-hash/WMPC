import api from '@/lib/api';

/**
 * Unified search — capability discovery (shared by every WMPC surface).
 *
 * GET /search/capabilities is the ONLY place the UI learns whether a search
 * mode can actually be served. Each mode therefore carries a truthful
 * `status`, an operator-facing `reason` and the exact `configuration` key that
 * would enable it, so the interface can say "not configured" instead of
 * showing a spinner forever or inventing results.
 */

export type SearchModeId = 'text' | 'voice' | 'image' | 'barcode' | 'ai';

export interface SearchModeCapability {
  id: SearchModeId;
  label: string;
  engine: string;
  available: boolean;
  status: string;
  reason?: string;
  configuration?: string;
  privacy: string;
  languages?: string[];
  /** True only when recorded audio can be transcribed by a server provider. */
  serverTranscriptionAvailable?: boolean;
  formats?: string[];
  maxUploadBytes?: number;
  accepts?: string[];
  ocrAvailable?: boolean;
  contentRecognitionAvailable?: boolean;
}

/** Mirror of the backend `SearchCapabilities` (services/searchCapabilities.service.ts). */
export interface SearchCapabilities {
  modes: SearchModeCapability[];
  relevance: { provider: string; ok: boolean; detail?: string };
  index: {
    visual: { indexedProducts: number; activeProducts: number; coverage: number };
    /** Catalogue writes are indexed post-commit; this is the documented lag. */
    indexingDelaySeconds: number;
    updatedAt: string;
  };
  ai: { runtimeAvailable: boolean; provider: string; model: string; grounded: boolean };
  retention: {
    uploadedImages: string;
    voiceAudio: string;
    searchQueries: string;
    assistantHistoryDays: number;
  };
}

/**
 * Used when the capabilities endpoint cannot be reached. It describes nothing as
 * available, so the UI shows "checking/unavailable" rather than pretending.
 */
const FALLBACK: SearchCapabilities = {
  modes: [],
  relevance: { provider: 'unknown', ok: false, detail: 'Capability endpoint unreachable' },
  index: { visual: { indexedProducts: 0, activeProducts: 0, coverage: 0 }, indexingDelaySeconds: 30, updatedAt: '' },
  ai: { runtimeAvailable: false, provider: 'unknown', model: 'unknown', grounded: true },
  retention: { uploadedImages: 'unknown', voiceAudio: 'unknown', searchQueries: 'unknown', assistantHistoryDays: 0 },
};

let cache: SearchCapabilities | null = null;
let inflight: Promise<SearchCapabilities> | null = null;

/** Capabilities change only on deploy/config changes — one fetch per session. */
export function getSearchCapabilities(force = false): Promise<SearchCapabilities> {
  if (cache && !force) return Promise.resolve(cache);
  if (inflight && !force) return inflight;
  inflight = api
    .get('/search/capabilities')
    .then((response) => {
      const data = (response.data?.data ?? null) as SearchCapabilities | null;
      if (!data || !Array.isArray(data.modes) || data.modes.length === 0) return FALLBACK;
      cache = data;
      return data;
    })
    .catch(() => FALLBACK)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function modeCapability(capabilities: SearchCapabilities | null, id: SearchModeId): SearchModeCapability | null {
  return capabilities?.modes.find((mode) => mode.id === id) ?? null;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(bytes % 1_048_576 === 0 ? 0 : 1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}
