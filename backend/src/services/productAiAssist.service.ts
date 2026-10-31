/**
 * AI listing assistant (Product Management Engine §6).
 *
 * Backed EXCLUSIVELY by the configured WMPC inference runtime
 * (aiInference.service — local Ollama via WMPC_AI_* env). When the runtime
 * is offline the endpoint returns 503; it never fabricates suggestions.
 * Output is always a suggestion the vendor must review and apply manually,
 * and prompts forbid inventing specifications/certifications/warranties.
 */
import { createError } from '../middleware/errorHandler.js';
import { getAiInferenceProvider, AiRuntimeUnavailableError } from './aiInference.service.js';

export type AiTask =
  | 'improve_title' | 'generate_description' | 'rewrite_description'
  | 'short_description' | 'seo_title' | 'meta_description'
  | 'keywords_tags' | 'suggest_category' | 'suggest_attributes'
  | 'image_alt_text' | 'translate' | 'missing_info';

const SYSTEM = `You are the WMPC marketplace listing assistant for Nigerian and international vendors.
Rules you must never break:
- Use ONLY facts the vendor provided. Never invent specifications, certifications, warranties, safety claims, dimensions, materials or compatibility.
- If a fact is missing, say what is missing instead of guessing.
- Write clear, honest sales copy without superlative spam ("best in the world") or keyword stuffing.
- Return ONLY the requested output, no preamble.`;

interface AssistContext {
  name?: string; description?: string; shortDescription?: string;
  categoryPath?: string; brand?: string; attributes?: Array<{ name: string; value: string }>;
  tags?: string[]; tone?: string; language?: string; imageAlt?: string;
}

function promptFor(task: AiTask, c: AssistContext): string {
  const facts = [
    c.name ? `Product name: ${c.name}` : '',
    c.brand ? `Brand: ${c.brand}` : '',
    c.categoryPath ? `Category: ${c.categoryPath}` : '',
    c.shortDescription ? `Short description: ${c.shortDescription}` : '',
    c.description ? `Current description: ${c.description.slice(0, 2000)}` : '',
    c.attributes?.length ? `Known specifications: ${c.attributes.map((a) => `${a.name}=${a.value}`).join('; ')}` : '',
    c.tags?.length ? `Tags: ${c.tags.join(', ')}` : '',
  ].filter(Boolean).join('\n');

  switch (task) {
    case 'improve_title':
      return `${facts}\n\nImprove the product title (max 120 characters, keep every fact, front-load brand + key attribute). Return the title only.`;
    case 'generate_description':
      return `${facts}\n\nWrite a product description using ONLY the facts above: 2 short paragraphs then a bullet list of the known specifications. If facts are too few for a paragraph, write what is known and list what the vendor should add. Plain text with simple HTML (<p>, <ul>, <li>, <strong>) allowed.`;
    case 'rewrite_description':
      return `${facts}\n\nRewrite the current description for clarity and readability (${c.tone ?? 'professional'} tone). Keep every fact identical; change none. Plain text with simple HTML allowed.`;
    case 'short_description':
      return `${facts}\n\nWrite a 1–2 sentence summary (max 200 characters) using only the facts above.`;
    case 'seo_title':
      return `${facts}\n\nWrite an SEO title of at most 60 characters.`;
    case 'meta_description':
      return `${facts}\n\nWrite a meta description of at most 160 characters summarising only known facts.`;
    case 'keywords_tags':
      return `${facts}\n\nSuggest up to 10 search tags buyers would type, comma-separated, lowercase, based only on the facts above.`;
    case 'suggest_category':
      return `${facts}\n\nSuggest the most specific marketplace category path (Department > Subcategory) for this product and one sentence why.`;
    case 'suggest_attributes':
      return `${facts}\n\nList specification fields a buyer would expect for this kind of product (names only, one per line). Do NOT provide values — the vendor must supply real values.`;
    case 'image_alt_text':
      return `${facts}\n\nWrite alt text (max 125 characters) for a product photo of this item${c.imageAlt ? ` currently labelled "${c.imageAlt}"` : ''}. Describe the product, not marketing claims.`;
    case 'translate':
      return `Translate the following product description into ${c.language ?? 'French'}, preserving every fact and number exactly:\n\n${c.description ?? ''}`;
    case 'missing_info':
      return `${facts}\n\nList the important listing information that is MISSING (specifications, sizing, compatibility, care, contents…), one per line. Do not guess values.`;
  }
}

export async function aiHealth() {
  const provider = getAiInferenceProvider();
  return provider.health();
}

export async function aiAssist(task: AiTask, context: AssistContext): Promise<{ suggestion: string; provider: string; model: string }> {
  if (!context.name && !context.description) {
    throw createError(400, 'AI_CONTEXT_REQUIRED', 'Add a product name or description first, so the assistant has real facts to work from.');
  }
  const provider = getAiInferenceProvider();
  try {
    const result = await provider.generate({
      system: SYSTEM,
      messages: [{ role: 'user', content: promptFor(task, context) }],
    });
    return { suggestion: result.text, provider: result.provider, model: result.model };
  } catch (err) {
    if (err instanceof AiRuntimeUnavailableError) {
      throw createError(503, 'AI_UNAVAILABLE', 'The WMPC AI runtime is currently unavailable. Your listing is unaffected — write the content manually or try again later.');
    }
    throw err;
  }
}
