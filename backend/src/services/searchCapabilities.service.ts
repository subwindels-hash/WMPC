/**
 * Unified search — capability discovery.
 *
 * `GET /api/v1/search/capabilities` is the single source of truth the web and
 * mobile clients use to decide what to RENDER. A mode is only advertised as
 * `available` when the platform can actually serve it; otherwise the client
 * shows the mode with the reason instead of a control that silently fails
 * (the "visible icon is not proof of a working feature" rule).
 *
 * Nothing secret is ever included: this reports booleans, limits, language
 * tags and provider NAMES. API keys stay server-side.
 */
import { env } from '../config/env.js';
import { getAiInferenceProvider, visionModelStatus, type VisionModelStatus } from './aiInference.service.js';
import { searchBackendHealth } from './searchBackends/router.js';
import { searchPlatformContext } from './search.service.js';
import { withTenantContext } from '../config/database.js';
import { trustedQrHosts } from './barcodeSearch.service.js';

export type SearchModeId = 'text' | 'voice' | 'image' | 'barcode' | 'ai';

export interface SearchModeCapability {
  id: SearchModeId;
  label: string;
  available: boolean;
  /** Where the work happens: browser, WMPC API, or a configured provider. */
  engine: string;
  /** Human-readable status shown next to the control. */
  status: string;
  /** Reason a mode is limited/unavailable — never a stack trace or a key. */
  reason?: string;
  /** What the operator must configure to turn a limited mode on. */
  configuration?: string;
  languages?: string[];
  /** Whether a recorded clip can be transcribed by the configured WMPC STT provider. */
  serverTranscriptionAvailable?: boolean;
  maxUploadBytes?: number;
  accepts?: string[];
  /** OCR is optional; image mode must not render it as active when unconfigured. */
  ocrAvailable?: boolean;
  /** Semantic object/color recognition is available only with the private local vision model. */
  contentRecognitionAvailable?: boolean;
  formats?: string[];
  /** Privacy statement for the mode (rendered in the UI, not just in docs). */
  privacy: string;
}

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

export function voiceLanguages(): string[] {
  return [...new Set(
    env.SEARCH_VOICE_LANGUAGES.split(',')
      .map((tag) => tag.trim())
      .filter((tag) => /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag)),
  )];
}

/** Server-side STT is only real when BOTH the endpoint and a key are set. */
export function serverSttConfigured(): boolean {
  return Boolean(env.AI_STT_API_URL && env.AI_STT_API_KEY);
}

export function ocrConfigured(): boolean {
  return Boolean(env.SEARCH_OCR_API_URL && env.SEARCH_OCR_API_KEY);
}

/** Image-search coverage: how much of the published catalogue is hashed. */
async function visualIndexCoverage(): Promise<{ visual: SearchCapabilities['index']['visual']; probeOk: boolean }> {
  try {
    const visual = await withTenantContext(searchPlatformContext(), async (dbtx) => {
      const [indexedProducts, activeProducts] = await Promise.all([
        dbtx.productVisualIndex.count({ where: { product: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } } }),
        dbtx.product.count({ where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } }),
      ]);
      return {
        indexedProducts,
        activeProducts,
        coverage: activeProducts > 0 ? Math.round((indexedProducts / activeProducts) * 100) / 100 : 0,
      };
    });
    return { visual, probeOk: true };
  } catch {
    // A coverage probe must never take the capabilities endpoint down — but a
    // FAILED probe must not masquerade as an empty index either: reporting
    // zeros as "no product images are indexed yet" sent users to rebuild an
    // index that may already be populated. The zero shape is kept for the
    // `index.visual` contract; `probeOk: false` switches the messaging to
    // "could not be checked".
    return { visual: { indexedProducts: 0, activeProducts: 0, coverage: 0 }, probeOk: false };
  }
}

async function aiRuntimeStatus(): Promise<SearchCapabilities['ai']> {
  const provider = getAiInferenceProvider();
  const health = await Promise.race([
    provider.health().catch(() => ({ available: false, provider: provider.kind, model: provider.model, error: 'runtime unavailable' })),
    new Promise<{ available: boolean; provider: string; model: string }>((resolve) => {
      setTimeout(() => resolve({ available: false, provider: provider.kind, model: provider.model }), 2_500);
    }),
  ]);
  return {
    runtimeAvailable: Boolean(health.available),
    provider: health.provider ?? provider.kind,
    model: health.model ?? provider.model,
    // Answers are always built from catalogue reads; the local model only
    // phrases them. That guarantee does not depend on the runtime being up.
    grounded: true,
  };
}

/**
 * Operator-facing notes for the image mode: what is missing and how to enable
 * it. Both notes can apply at once, so they are concatenated rather than
 * overwriting each other.
 */
export function imageConfiguration(indexedProducts: number, ocr: boolean, vision: VisionModelStatus): string | undefined {
  const notes: string[] = [];
  if (indexedProducts === 0) {
    notes.push('Run POST /api/v1/search/image/reindex (admin) to hash published cover images, or publish a product with an image — cover images are indexed after commit.');
  }
  if (!vision.available) {
    const modelStep = vision.model
      ? `install ${vision.model} in the private Ollama runtime`
      : 'set WMPC_AI_VISION_MODEL to an installed vision-capable Ollama model (for example qwen2.5vl:3b)';
    notes.push(`Optional: ${modelStep} to identify visible objects, colors and styles and search listing text. Images stay inside WMPC's private runtime.`);
  }
  if (!ocr) {
    notes.push('Optional: set SEARCH_OCR_API_URL and SEARCH_OCR_API_KEY to also read text inside photos (OCR).');
  }
  return notes.length ? notes.join(' ') : undefined;
}

export async function searchCapabilities(): Promise<SearchCapabilities> {
  const [relevance, coverage, ai, vision] = await Promise.all([
    searchBackendHealth().catch(() => ({ provider: 'postgres', ok: true })),
    visualIndexCoverage(),
    aiRuntimeStatus(),
    visionModelStatus().catch(() => ({ available: false, model: env.WMPC_AI_VISION_MODEL ?? null, detail: 'The private vision model could not be checked.' })),
  ]);
  const visual = coverage.visual;
  const visualProbeOk = coverage.probeOk;

  const modes: SearchModeCapability[] = [
    {
      id: 'text',
      label: 'Text search',
      available: true,
      engine: `WMPC search API (${relevance.provider} relevance)`,
      status: 'Live — searches the published catalogue, services, vendors and providers.',
      privacy: 'Your query is stored with your search history (your account only) and in aggregate search analytics.',
    },
    {
      id: 'voice',
      label: 'Voice search',
      available: true,
      engine: serverSttConfigured() ? 'Browser speech recognition + WMPC speech-to-text fallback' : 'Browser speech recognition (Web Speech API)',
      status: serverSttConfigured()
        ? 'Live — the browser engine is used first; recorded audio can also be transcribed by the configured WMPC speech-to-text provider.'
        : 'Live on browsers with speech recognition. You can always review and edit the transcript before searching.',
      ...(serverSttConfigured()
        ? {}
        : {
          reason: 'No server-side speech-to-text provider is configured, so browsers without speech recognition cannot transcribe audio.',
          configuration: 'Set AI_STT_API_URL and AI_STT_API_KEY on the API to enable the recorded-audio fallback.',
        }),
      languages: voiceLanguages(),
      serverTranscriptionAvailable: serverSttConfigured(),
      maxUploadBytes: env.SEARCH_VOICE_MAX_AUDIO_BYTES,
      privacy: 'Audio is transcribed and then discarded — WMPC does not store voice recordings. Only the resulting text query is kept.',
    },
    {
      id: 'image',
      label: 'Image search',
      // The endpoint always works; matching needs a populated visual index.
      available: true,
      engine: vision.available
        ? `Perceptual visual index + private local image recognition (${vision.model})`
        : 'WMPC visual index (perceptual hash) — local content recognition is not configured',
      status: `${visualProbeOk
        ? visual.indexedProducts > 0
          ? `Live — ${visual.indexedProducts} published product image${visual.indexedProducts === 1 ? '' : 's'} indexed for visual matching.`
          : 'Uploads are accepted, but no product images are indexed yet, so visual matches will be empty.'
        : 'Live — the visual index coverage could not be checked right now, so how much is indexed is unknown.'} ${vision.available
        ? 'Image content recognition is enabled for visible objects and attributes.'
        : 'This deployment currently matches visual patterns only; configure a private vision model to search by what is in the photo.'}`,
      ...(!vision.available && visual.indexedProducts > 0
        ? { reason: 'Image uploads are matched by perceptual similarity only until a private vision-capable model is installed.' }
        : visual.indexedProducts === 0
          ? { reason: visualProbeOk ? 'The visual index is empty. Image search reports this honestly instead of returning unrelated products.' : 'The coverage probe failed; this does not mean the visual index is empty. Retry in a moment.' }
          : {}),
      maxUploadBytes: env.SEARCH_IMAGE_MAX_BYTES,
      ocrAvailable: ocrConfigured(),
      contentRecognitionAvailable: vision.available,
      // Keep this in sync with detectImageType(): HEIC is intentionally not
      // accepted because sharp's licensed HEIF decoder is not part of WMPC.
      accepts: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'],
      privacy: 'Uploaded photos are decoded in memory and stripped of EXIF/GPS metadata. When enabled, visible-content recognition runs only on WMPC’s private local vision model; photos are not sent to a third-party AI provider or stored.',
      configuration: imageConfiguration(visual.indexedProducts, ocrConfigured(), vision),
    },
    {
      id: 'barcode',
      label: 'Barcode & QR',
      available: true,
      engine: 'Device camera decoding + WMPC catalogue identifier lookup',
      status: 'Live — scans resolve to real listings through published barcodes, SKUs and serial numbers.',
      maxUploadBytes: env.SEARCH_IMAGE_MAX_BYTES,
      formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'GTIN-14', 'Code 128', 'QR Code'],
      privacy: 'Scanned barcodes are matched against the catalogue and counted in search analytics. QR payloads that may contain personal data (contacts, Wi-Fi, external links) are classified only — the raw payload is never stored.',
      configuration: `QR links are treated as internal only for: ${trustedQrHosts().join(', ')}. External links are shown as text and never opened automatically.`,
    },
    {
      id: 'ai',
      label: 'WMPC AI',
      available: true,
      engine: ai.runtimeAvailable ? `WMPC AI runtime (${ai.provider} · ${ai.model}) over the live catalogue` : 'Deterministic catalogue grounding (local AI runtime offline)',
      status: ai.runtimeAvailable
        ? 'Live — natural-language requests are answered from real catalogue reads.'
        : 'Live — the local AI runtime is offline, so answers are built directly from catalogue search results and clearly labelled.',
      ...(ai.runtimeAvailable
        ? {}
        : {
          reason: 'The private WMPC AI runtime did not answer a health check.',
          configuration: `Start the local inference runtime at ${env.WMPC_AI_BASE_URL} (model ${env.WMPC_AI_MODEL}). No external AI provider or paid key is used.`,
        }),
      privacy: 'Assistant answers are grounded on catalogue reads and labelled as AI-generated. Consequential actions are only prepared, and run only after you confirm them through the authorized workflow.',
    },
  ];

  return {
    modes,
    relevance,
    index: {
      visual,
      // Product writes re-index post-commit (search backend + visual hash);
      // this is the documented worst-case lag clients may quote to shoppers.
      indexingDelaySeconds: 30,
      updatedAt: new Date().toISOString(),
    },
    ai,
    retention: {
      uploadedImages: 'Not stored. Decoded in memory for visual hashing/OCR and optional private local vision recognition, then discarded when the request ends.',
      voiceAudio: 'Not stored. Transcribed by the browser or the configured provider, then discarded.',
      searchQueries: 'Query text, result count, latency and clicks are kept in search analytics; your recent-search list is kept until you clear it.',
      assistantHistoryDays: 90,
    },
  };
}
