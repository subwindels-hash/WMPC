/**
 * Assistant multimodal intake.
 *
 * The product already has four working search modes (text, voice, image,
 * barcode/QR) behind `POST /search/*`. This module does NOT re-implement any of
 * them: it adapts those existing services to the assistant so a photo, a scan
 * or a spoken clip becomes the SAME grounded answer a typed question produces,
 * and every capability that is not configured fails with a reason instead of a
 * fake result.
 *
 * Rules enforced here:
 *  • A scanned code, a photo and a transcript are all treated as untrusted
 *    input. Nothing decoded from a QR/barcode is executed, followed or echoed
 *    as an instruction.
 *  • Results are only ever the rows the existing services returned. When a
 *    service finds nothing, the answer says so.
 *  • Optional providers (server STT, OCR) report `available: false` when the
 *    deployment has not configured them — never a silent empty success.
 */
import { barcodeLookup, classifyQrPayload, validateBarcodeInput } from './barcodeSearch.service.js';
import { searchByImage, visualIndexStats } from './imageSearch.service.js';
import { transcribeAudio, voiceEngines } from './voiceSearch.service.js';
import { ocrEnabled } from './searchOcr.service.js';
import { env } from '../config/env.js';

export type AssistantModality = 'text' | 'voice' | 'image' | 'barcode';

export interface AssistantModalityResult {
  modality: AssistantModality;
  ok: boolean;
  /** What the assistant should answer with (grounded text). */
  answer: string;
  /** Query the text pipeline would have received, when one could be derived. */
  derivedQuery?: string;
  /** Rows the existing search service actually returned. */
  items: Array<Record<string, unknown>>;
  /** Populated when the capability itself is unavailable. */
  unavailable?: { code: string; detail: string };
  safetyNote?: string;
}

function price(value: unknown, currency: unknown): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 'price on request';
  return `${String(currency ?? 'NGN') === 'NGN' ? '₦' : `${String(currency)} `}${numeric.toLocaleString('en-NG')}`;
}

/** Real, deployment-specific capability report (no optimistic defaults). */
export async function assistantModalities() {
  const [stats, engines] = await Promise.all([
    // `null` = the coverage probe FAILED. That is not the same as an empty
    // index: claiming "no product images are indexed" on a transient DB error
    // sent users to rebuild an index that was already populated.
    visualIndexStats().catch(() => null),
    Promise.resolve(voiceEngines()),
  ]);
  const serverStt = engines.find(engine => engine.id === 'server');
  return {
    text: { available: true, detail: 'Typed questions run through the grounded catalogue and published-content retrieval.' },
    voice: {
      input: { available: true, detail: 'On-device speech recognition in the browser/native app; the transcript is reviewed before it is sent.' },
      serverTranscription: { available: Boolean(serverStt?.available), detail: serverStt?.detail ?? 'Server speech-to-text is not configured.' },
      output: { available: true, detail: 'Client-side speech synthesis reads the answer aloud; no audio is stored server-side.' },
    },
    image: {
      available: stats !== null && stats.indexedProducts > 0,
      detail: stats === null
        ? 'Visual index coverage could not be checked right now — photo matching may still work. Retry in a moment.'
        : stats.indexedProducts > 0
          ? `${stats.indexedProducts} of ${stats.activeProducts} active products have a visual index entry.`
          : 'No product images are indexed yet, so visual matching cannot return matches.',
      indexedProducts: stats?.indexedProducts ?? 0,
      activeProducts: stats?.activeProducts ?? 0,
      // This modality is carried in JSON as base64 (unlike the main Image tab's
      // multipart upload), so cap it below the API body/schema limits. The main
      // Image tab remains available for larger photos.
      maxUploadBytes: Math.min(env.SEARCH_IMAGE_MAX_BYTES, 5 * 1024 * 1024),
    },
    ocr: { available: ocrEnabled(), detail: ocrEnabled() ? 'Text extraction is configured.' : 'Text extraction is not configured; visual matching only.' },
    barcode: { available: true, detail: 'EAN/UPC/Code128/ITF/QR payloads resolve against product barcodes, SKUs and serial numbers.' },
  };
}

/** A scanned code → grounded listing answer. */
export async function answerBarcodeScan(code: string, options: { format?: string | null } = {}): Promise<AssistantModalityResult> {
  const trimmed = String(code ?? '').trim();
  if (!trimmed) {
    return { modality: 'barcode', ok: false, answer: 'The scan was empty. Please scan the code again or type it in.', items: [], unavailable: { code: 'EMPTY_SCAN', detail: 'No code was supplied.' } };
  }
  const validation = validateBarcodeInput(trimmed, options.format ?? null);
  const qr = validation.format === 'QR' ? classifyQrPayload(validation.code) : null;
  const result = await barcodeLookup(trimmed, { format: options.format ?? null }).catch(error => ({
    code: trimmed, scannedValue: trimmed, format: validation.format, matchedBy: null, found: false,
    product: null, additionalMatches: [], alternatives: [], qr, analyticsLabel: 'error',
    message: `The barcode lookup service is unavailable right now (${(error as Error).message}). This does not mean the product is missing.`,
  }));
  const grounded = [result.product, ...result.additionalMatches, ...result.alternatives].filter(Boolean) as unknown as Array<Record<string, unknown>>;
  const items = grounded.map(row => {
    const id = Number(row.id);
    const productType = String(row.product_type ?? '').toUpperCase();
    const route = productType === 'SERVICE' || productType === 'BOOKING' ? 'services' : 'products';
    // Build the route from the numeric catalogue ID rather than trusting a
    // returned URL. This prevents a malformed stored URL from becoming an
    // assistant action or an open redirect.
    const url = Number.isSafeInteger(id) && id > 0 ? `/${route}/${id}` : '/search';
    return {
      id: row.id,
      title: row.name ?? row.title,
      price: row.price ?? null,
      currency: row.currency ?? 'NGN',
      stock: row.stock ?? null,
      product_type: row.product_type ?? 'PHYSICAL',
      url,
      source: 'barcode',
    };
  });
  // QR safety comes from the barcode service's own classification: WMPC never
  // opens an external URL and never executes a scheme. Anything that is not an
  // internal WMPC reference is surfaced as data with its warning attached.
  const classification = result.qr ?? qr;
  const internalQr = classification != null && ['WMPC_PRODUCT', 'WMPC_LISTING', 'WMPC_GIFT_CARD', 'WMPC_EVENT_TICKET', 'WMPC_INTERNAL'].includes(classification.kind);
  const safetyNote = classification && !internalQr
    ? (classification.warning ?? classification.note ?? 'The QR payload was not opened or executed — WMPC only reads codes as data.')
    : undefined;
  if (!result.found || !result.product) {
    return {
      modality: 'barcode', ok: false, answer: result.message || 'That code does not match any published WMPC listing. Nothing is implied about the product beyond the catalogue not containing it.', items, ...(safetyNote ? { safetyNote } : {}),
    };
  }
  const row = result.product as unknown as Record<string, unknown>;
  const lines = [
    `Scanned ${result.format.replace(/_/g, ' ')} ${result.code} — found “${String(row.name ?? 'listing')}” on WMPC.`,
    `Price ${price(row.price, row.currency)}, ${row.stock == null ? 'availability shown on the listing' : `stock ${String(row.stock)}`}.`,
    'Details are taken from the published listing; check the listing page for the current price and stock.',
  ];
  if (safetyNote) lines.push(safetyNote);
  return { modality: 'barcode', ok: true, answer: lines.join('\n'), items, ...(safetyNote ? { safetyNote } : {}) };
}

/** A photo → visually similar published listings (visual index only). */
export async function answerImageSearch(imageBuffer: Buffer): Promise<AssistantModalityResult> {
  try {
    const result = await searchByImage(imageBuffer, { limit: 6 });
    const items = result.matches.map(match => ({
      id: match.product.id, title: match.product.name, price: match.product.price, currency: match.product.currency,
      stock: match.product.stock, url: `/products/${match.product.id}`, similarity: match.similarity, source: 'visual_index',
    })) as Array<Record<string, unknown>>;
    if (!items.length) {
      return {
        modality: 'image', ok: false,
        answer: 'No visually similar published listing was found. The visual index only contains products whose images have been indexed — this is not a statement that the product does not exist.',
        items, unavailable: { code: 'NO_VISUAL_MATCH', detail: 'No match within the similarity threshold.' },
      };
    }
    return {
      modality: 'image', ok: true,
      answer: `I found ${items.length} visually similar published listing${items.length === 1 ? '' : 's'}. Similarity is based on image hashing only — it does not confirm the item is the same product, condition or model:\n${items.slice(0, 5).map(row => `• ${String(row.title)} — ${price(row.price, row.currency)}`).join('\n')}`,
      items,
    };
  } catch (error) {
    return {
      modality: 'image', ok: false,
      answer: 'Image search is unavailable right now, so I have not matched your photo to anything. Please try again later or describe the item in words.',
      items: [], unavailable: { code: 'IMAGE_SEARCH_UNAVAILABLE', detail: (error as Error).message },
    };
  }
}

/** A spoken clip → transcript → the ordinary text pipeline. */
export async function transcribeForAssistant(input: { audioBase64?: string; audioMimeType?: string; audioFilename?: string; language?: string; webSpeechText?: string }): Promise<{ ok: boolean; transcript?: string; unavailable?: { code: string; detail: string } }> {
  try {
    const result = await transcribeAudio(input);
    const transcript = String(result.text ?? '').trim();
    return transcript ? { ok: true, transcript } : { ok: false, unavailable: { code: 'EMPTY_TRANSCRIPT', detail: 'The recording produced no text.' } };
  } catch (error) {
    return { ok: false, unavailable: { code: 'STT_UNAVAILABLE', detail: (error as Error).message } };
  }
}
