import crypto from 'node:crypto';
import { createError } from '../../middleware/errorHandler.js';

// ============================================================
// Builder phase 2 rules — PURE (spec §11 popups, §26 personalization,
// §30 import/export safety, §38 media library).
//
// Popup triggers, A/B assignment, media validation and loop binding all live
// here so the behaviour a customer actually experiences (does this popup fire?
// which variant do I get? is this upload safe?) is unit-testable without a
// browser or a database.
// ============================================================

// ---- Popups (§11) ---------------------------------------------------------

export const POPUP_TRIGGERS = ['page_load', 'delay', 'scroll', 'exit_intent', 'click'] as const;
export type PopupTrigger = (typeof POPUP_TRIGGERS)[number];

export const POPUP_FREQUENCIES = ['always', 'once_per_session', 'once_per_day', 'once_ever'] as const;
export type PopupFrequency = (typeof POPUP_FREQUENCIES)[number];

export interface PopupSettings {
  trigger?: string;
  /** Seconds for `delay`, percent for `scroll`, CSS selector for `click`. */
  triggerValue?: string | number;
  frequency?: string;
  popupPosition?: 'center' | 'top' | 'bottom' | 'corner';
  popupSize?: 'sm' | 'md' | 'lg';
}

export interface NormalizedPopup {
  trigger: PopupTrigger;
  delaySeconds: number;
  scrollPercent: number;
  clickSelector: string | null;
  frequency: PopupFrequency;
  position: 'center' | 'top' | 'bottom' | 'corner';
  size: 'sm' | 'md' | 'lg';
}

/**
 * Normalize merchant popup settings into something the runtime can act on.
 * Bad values fall back to safe defaults rather than throwing — a misconfigured
 * popup should behave conservatively, not break the storefront.
 */
export function normalizePopupSettings(raw: PopupSettings | null | undefined): NormalizedPopup {
  const settings = raw ?? {};
  const trigger = (POPUP_TRIGGERS as readonly string[]).includes(String(settings.trigger))
    ? settings.trigger as PopupTrigger
    : 'page_load';
  const frequency = (POPUP_FREQUENCIES as readonly string[]).includes(String(settings.frequency))
    ? settings.frequency as PopupFrequency
    : 'once_per_session';

  const rawValue = settings.triggerValue;
  const numeric = Number(rawValue);
  return {
    trigger,
    // A delay is clamped to 0–120s: nobody benefits from a popup 20 minutes in.
    delaySeconds: trigger === 'delay' ? Math.min(120, Math.max(0, Number.isFinite(numeric) ? numeric : 5)) : 0,
    scrollPercent: trigger === 'scroll' ? Math.min(100, Math.max(1, Number.isFinite(numeric) ? numeric : 50)) : 0,
    clickSelector: trigger === 'click' && typeof rawValue === 'string'
      // Only a simple id/class/tag selector — never an arbitrary expression.
      ? (/^[#.]?[A-Za-z][\w-]{0,60}$/.test(rawValue.trim()) ? rawValue.trim() : null)
      : null,
    frequency,
    position: (['center', 'top', 'bottom', 'corner'] as const).includes(settings.popupPosition as 'center')
      ? settings.popupPosition as 'center'
      : 'center',
    size: (['sm', 'md', 'lg'] as const).includes(settings.popupSize as 'md') ? settings.popupSize as 'md' : 'md',
  };
}

/**
 * Frequency gate. `lastShownAt` comes from the visitor's own storage, so the
 * decision is local and needs no tracking cookie.
 */
export function popupAllowedByFrequency(
  frequency: PopupFrequency,
  lastShownAt: number | null | undefined,
  shownThisSession: boolean,
  now: number = Date.now(),
): boolean {
  switch (frequency) {
    case 'always': return true;
    case 'once_per_session': return !shownThisSession;
    case 'once_per_day': return !lastShownAt || now - lastShownAt >= 24 * 60 * 60 * 1000;
    case 'once_ever': return !lastShownAt;
    default: return !shownThisSession;
  }
}

// ---- A/B experiments (§26) ------------------------------------------------

export interface ExperimentVariant {
  key: string;
  documentId: number;
  weight: number;
}

/**
 * Deterministic weighted assignment. The same visitor id always lands on the
 * same variant (no flicker between page views, no server-side session), and
 * the distribution follows the configured weights.
 */
export function assignVariant<T extends ExperimentVariant>(visitorId: string, variants: T[]): T | null {
  const eligible = variants.filter((variant) => Number(variant.weight) > 0);
  if (eligible.length === 0) return null;
  const total = eligible.reduce((sum, variant) => sum + Number(variant.weight), 0);
  if (total <= 0) return null;

  // A stable hash of the visitor id → a point on the weight line.
  const digest = crypto.createHash('sha256').update(String(visitorId)).digest();
  const bucket = digest.readUInt32BE(0) % total;

  let cursor = 0;
  for (const variant of eligible) {
    cursor += Number(variant.weight);
    if (bucket < cursor) return variant;
  }
  return eligible[eligible.length - 1];
}

export function validateVariants(variants: Array<{ key?: string; documentId?: number; weight?: number }>): ExperimentVariant[] {
  if (!Array.isArray(variants) || variants.length < 2) {
    throw createError(400, 'INVALID_EXPERIMENT', 'An experiment needs at least two variants');
  }
  if (variants.length > 5) {
    throw createError(400, 'INVALID_EXPERIMENT', 'An experiment may have at most five variants');
  }
  const keys = new Set<string>();
  const normalized = variants.map((variant) => {
    const key = String(variant.key ?? '').trim().toUpperCase().slice(0, 8);
    if (!/^[A-Z0-9_]{1,8}$/.test(key)) throw createError(400, 'INVALID_VARIANT_KEY', `Invalid variant key "${variant.key}"`);
    if (keys.has(key)) throw createError(400, 'DUPLICATE_VARIANT_KEY', `Duplicate variant key ${key}`);
    keys.add(key);
    const documentId = Number(variant.documentId);
    if (!Number.isInteger(documentId) || documentId <= 0) throw createError(400, 'INVALID_VARIANT_DOCUMENT', 'Each variant needs a document');
    const weight = Number(variant.weight ?? 50);
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) throw createError(400, 'INVALID_VARIANT_WEIGHT', 'Variant weight must be between 0 and 100');
    return { key, documentId, weight: Math.round(weight) };
  });
  if (normalized.reduce((sum, variant) => sum + variant.weight, 0) === 0) {
    throw createError(400, 'INVALID_EXPERIMENT', 'At least one variant must have a non-zero weight');
  }
  return normalized;
}

/** Conversion rate with the sample size that produced it — never a bare percentage. */
export function variantPerformance(variant: { impressions: number; conversions: number }): {
  impressions: number; conversions: number; rate: number; confident: boolean;
} {
  const impressions = Math.max(0, Number(variant.impressions) || 0);
  const conversions = Math.max(0, Number(variant.conversions) || 0);
  const rate = impressions === 0 ? 0 : Math.round((conversions / impressions) * 10_000) / 100;
  return {
    impressions,
    conversions,
    rate,
    // Below ~100 impressions a rate is noise; the UI says so rather than
    // inviting a decision on three visits.
    confident: impressions >= 100,
  };
}

// ---- Media library (§38) --------------------------------------------------

export const ALLOWED_MEDIA_MIME = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml)|video\/(mp4|webm)|application\/pdf)$/i;
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export function isAllowedMediaType(mime: string): boolean {
  return ALLOWED_MEDIA_MIME.test(String(mime ?? ''));
}

/**
 * Media filenames are shown in the picker and used in URLs. Strip directory
 * traversal, control characters and double extensions before anything is
 * stored — the upload middleware already renames on disk, this protects the
 * label and any URL built from it.
 */
export function sanitizeMediaFilename(raw: string): string {
  const base = String(raw ?? 'file')
    .replace(/[\\/]/g, '-')
    .replace(/[^\w.\- ]/g, '')
    .replace(/\.{2,}/g, '.')
    .trim()
    .slice(0, 120);
  return base || 'file';
}

export function normalizeMediaFolder(raw: unknown): string {
  const folder = String(raw ?? '').trim().toLowerCase().replace(/[^a-z0-9 _-]/g, '').slice(0, 60);
  return folder || 'uncategorised';
}

export function assertMediaUpload(file: { mimetype?: string; size?: number } | undefined): void {
  if (!file) throw createError(400, 'NO_FILE', 'A file is required');
  if (!isAllowedMediaType(String(file.mimetype))) {
    throw createError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Only images, mp4/webm video and PDF may be uploaded');
  }
  if (Number(file.size) > MAX_MEDIA_BYTES) {
    throw createError(400, 'FILE_TOO_LARGE', 'Files must be 10 MB or smaller');
  }
}

// ---- Form definitions (§12) ----------------------------------------------

export const FORM_FIELD_TYPES = [
  'text', 'email', 'phone', 'number', 'url', 'textarea', 'select', 'checkbox',
  'radio', 'date', 'time', 'file', 'hidden', 'acceptance',
] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export interface FormFieldDefinition {
  name: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  step?: number;
  validation?: { minLength?: number; maxLength?: number; pattern?: string };
  /** Show this field only when another field has a given value. */
  showWhen?: { field: string; equals: string };
}

/**
 * Normalize a visually-designed form. Field names become safe identifiers,
 * types are allow-listed, choice fields must actually have choices, and
 * conditional rules may only reference a field that exists.
 */
export function sanitizeFormFields(raw: unknown): FormFieldDefinition[] {
  if (!Array.isArray(raw)) throw createError(400, 'INVALID_FORM', 'Fields must be a list');
  if (raw.length === 0) throw createError(400, 'INVALID_FORM', 'A form needs at least one field');
  if (raw.length > 60) throw createError(400, 'INVALID_FORM', 'A form may have at most 60 fields');

  const names = new Set<string>();
  const fields = raw.map((entry, index) => {
    const field = (entry ?? {}) as Record<string, unknown>;
    const type = String(field.type ?? 'text') as FormFieldType;
    if (!(FORM_FIELD_TYPES as readonly string[]).includes(type)) {
      throw createError(400, 'INVALID_FIELD_TYPE', `Unsupported field type "${field.type}"`);
    }
    const name = String(field.name ?? `field_${index + 1}`)
      .trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_{2,}/g, '_').slice(0, 40) || `field_${index + 1}`;
    if (names.has(name)) throw createError(400, 'DUPLICATE_FIELD', `Duplicate field name "${name}"`);
    names.add(name);

    const options = Array.isArray(field.options)
      ? field.options.map((option) => String(option).slice(0, 120)).filter(Boolean).slice(0, 50)
      : [];
    if (['select', 'radio'].includes(type) && options.length === 0) {
      throw createError(400, 'MISSING_OPTIONS', `"${name}" is a choice field and needs at least one option`);
    }

    const validation = (field.validation ?? {}) as Record<string, unknown>;
    return {
      name,
      label: String(field.label ?? name).slice(0, 160),
      type,
      required: field.required === true,
      placeholder: field.placeholder ? String(field.placeholder).slice(0, 160) : undefined,
      helpText: field.helpText ? String(field.helpText).slice(0, 300) : undefined,
      ...(options.length ? { options } : {}),
      ...(validation.minLength !== undefined || validation.maxLength !== undefined || validation.pattern !== undefined
        ? {
          validation: {
            ...(Number.isFinite(Number(validation.minLength)) ? { minLength: Number(validation.minLength) } : {}),
            ...(Number.isFinite(Number(validation.maxLength)) ? { maxLength: Number(validation.maxLength) } : {}),
            ...(typeof validation.pattern === 'string' ? { pattern: validation.pattern.slice(0, 200) } : {}),
          },
        }
        : {}),
      ...(field.showWhen && typeof field.showWhen === 'object'
        ? {
          showWhen: {
            field: String((field.showWhen as Record<string, unknown>).field ?? '').slice(0, 40),
            equals: String((field.showWhen as Record<string, unknown>).equals ?? '').slice(0, 120),
          },
        }
        : {}),
    } as FormFieldDefinition;
  });

  for (const field of fields) {
    if (field.showWhen && !names.has(field.showWhen.field)) {
      throw createError(400, 'INVALID_CONDITION', `"${field.name}" depends on unknown field "${field.showWhen.field}"`);
    }
  }
  return fields;
}

/** Fields visible for a given set of answers (conditional logic). */
export function visibleFormFields(fields: FormFieldDefinition[], answers: Record<string, unknown>): FormFieldDefinition[] {
  return fields.filter((field) => {
    if (!field.showWhen) return true;
    return String(answers[field.showWhen.field] ?? '') === field.showWhen.equals;
  });
}

// ---- Loop datasets (§23) --------------------------------------------------

export const LOOP_SOURCES = ['products', 'services', 'categories', 'stores', 'reviews', 'blog', 'collections'] as const;
export type LoopSource = (typeof LOOP_SOURCES)[number];

export function isLoopSource(raw: unknown): raw is LoopSource {
  return (LOOP_SOURCES as readonly string[]).includes(String(raw ?? ''));
}

/**
 * Which binding source a loop item exposes to its children. A loop over
 * stores binds `store.*`, a loop over reviews binds `review.*` — this is what
 * keeps the binding allow-list meaningful inside a repeat.
 */
export function loopBindingSource(source: LoopSource): 'product' | 'category' | 'store' | 'review' | 'page' | 'collection' {
  switch (source) {
    case 'categories': return 'category';
    case 'stores': return 'store';
    case 'reviews': return 'review';
    case 'blog': return 'page';
    case 'collections': return 'collection';
    case 'services':
    case 'products':
    default: return 'product';
  }
}
