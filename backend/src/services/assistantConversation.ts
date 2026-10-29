import { isGiftCardQuery, giftCardSelection, normalizeCatalogueQuery } from './catalogueQuery.js';
import { correctToken, detectDiscoveryIntent, meaningfulTokens, normalizeText, parseDiscoveryFilters, type AvailabilityFilter } from './discoveryIntent.js';

export interface ConversationState { kind: 'PRODUCT' | 'SERVICE' | 'PROVIDER'; query: string; minPrice?: number; maxPrice?: number; city?: string; sort?: 'price_asc'; availability?: AvailabilityFilter; inStockOnly?: boolean; availableOnly?: boolean; productType?: string; currency?: string; denomination?: number }
export interface ConversationDecision { intent: string; answer?: string; state?: ConversationState; knowledge?: string }
const filler = new Set('help buy purchase shop shopping product products something item items sell sells have offer offers you your im m am available tell looking get want particular seller store name type similar option cheapest show searching somebody someone good could would what about only those ones instead please rather now also just there got any suggest recommend recommendations options lets let us greet hey hi hello kindly do does give me show could you need'.split(' '));

const intentVocabulary = ['products', 'services', 'vendors', 'shipping', 'refund', 'summarize', 'summarise', 'tracking', 'delivery', 'wallet', 'registration', 'policy'];

/** Correct only intent markers, never IDs, locations, money, or arbitrary
 * catalogue nouns. SQL discovery retains its existing catalogue typo expansion. */
function intentText(message: string): string {
  return normalizeText(message.replace(/[’']/g, '')).split(' ').map(token => {
    if (token.length < 5 || intentVocabulary.includes(token)) return token;
    const fix = correctToken(token, intentVocabulary);
    const transposed = fix.corrected && token.length === fix.corrected.length && [...token].some((_, i) => i + 1 < token.length && token.slice(0, i) + token[i + 1] + token[i] + token.slice(i + 2) === fix.corrected);
    return fix.distance === 1 || transposed ? fix.corrected ?? token : token;
  }).join(' ').replace(/^(?:hi|hey|hello|good morning|good afternoon|good evening)(?: there)? (?=(?:can|could|please|find|show|i|what|where|how|help)\b)/, '');
}

/** Intent and slot resolution are separate from retrieval. Client state is never authority for private data. */
export function understand(message: string, previous?: ConversationState): ConversationDecision {
  const text = intentText(message);
  if (/^(?:(?:hey|hi|hello) )?(?:how are you(?: doing)?|how you doing|whats up)$/.test(text)) return { intent: 'casual', answer: 'I’m doing well, thank you for asking! How can I help you today?' };
  if (/^(hello|hi|hey|hiya|helo|hii|good morning|good afternoon|good evening)( there| everyone)?$/.test(text)) return { intent: 'greeting', answer: 'Hello! 👋 Welcome to WMPC. I can help you find products, services and vendors, or answer marketplace questions.' };
  if (/^(how are you( doing)?|how you doing|whats up)$/.test(text)) return { intent: 'casual', answer: 'I’m doing well, thank you for asking! How can I help you today?' };
  if (/^(thank you|thanks|thankyou|thanks a lot|many thanks)$/.test(text)) return { intent: 'thanks', answer: 'You’re welcome! Is there anything else I can help you find on WMPC?' };
  if (/^(goodbye|bye|see you later)$/.test(text)) return { intent: 'farewell', answer: 'Goodbye! Come back whenever you need help.' };
  if (/^(please help me|can you help me|help|what can you do)$/.test(text)) return { intent: 'help', answer: 'I can help find products, professional services or vendors, and guide you to order and account support. What would you like help with?' };
  const giftFollowup = previous?.productType === 'GIFT_CARD' && /^(?:\s*(?:NGN|USD|GBP|EUR|CAD|AUD|GHS|KES|ZAR|AED|INR|naira|₦|\d|under|below|over|above|in |for |the |show |all ))/i.test(message);
  if (isGiftCardQuery(message) || giftFollowup) {
    const redeem = /\bredeem|redemption\b/.test(text), selling = /\bsell|exchange|trade|cash out\b/.test(text);
    if (redeem && selling) return { intent: 'gift_card_clarify', answer: 'Do you want to spend or redeem a WMPC card, or sell/exchange a card through Gift Card Trading? Never share its code or PIN here.' };
    if (selling) return { intent: 'gift_card_sell' };
    if (/\bbalance\b/.test(text)) return { intent: 'gift_card_balance' };
    if (redeem) return { intent: 'gift_card_redeem' };
    if (/\b(how|work|works|send|someone|recipient|explain)\b/.test(text) && !/\b(buy|purchase|want)\b/.test(text)) return { intent: 'gift_card_help', knowledge: 'gift card' };
    const selection = giftCardSelection(message);
    const subjectTerms = meaningfulTokens(normalizeCatalogueQuery(message)).filter(term => !filler.has(term) && !['gift', 'card', 'where', 'which', 'digital', 'currency'].includes(term) && !/^[₦$€£]?\d/.test(term) && term !== selection.currency?.toLowerCase());
    const giftQuery = giftFollowup ? previous!.query : ['gift', 'card', ...subjectTerms].join(' ');
    const bounds = parseDiscoveryFilters(message);
    const range = /\b(under|below|over|above|less than|more than|up to)\b/.test(text);
    return { intent: 'gift_card_buy', state: { kind: 'PRODUCT', query: giftQuery, productType: 'GIFT_CARD', ...(giftFollowup ? previous : {}), ...selection, ...(range ? { denomination: undefined, minPrice: bounds.minPrice, maxPrice: bounds.maxPrice } : {}) } };
  }
  if (/\bwho sells (this|that) (item|product)\b/.test(text)) return { intent: 'product_vendor', answer: 'Please share the product link so I can identify its actual vendor.' };
  if (/\b(change|edit|update|manage)\b/.test(text) && /\b(account|profile|details)\b/.test(text)) return { intent: 'navigation', answer: 'Sign in, then open Profile & settings (/profile) to manage your personal details, addresses, security and preferences.' };
  if (/\b(track|tracking|where)\b/.test(text) && /\b(order|package)\b/.test(text) && /\b(find|buy|shop)\b/.test(text)) return { intent: 'clarify', answer: 'Would you like to find something or track an order first?' };
  if (/\b(order|package|shipped|tracking)\b/.test(text) && /\b(track|where|arrive|arrived|shipped|tracking)\b/.test(text)) return { intent: /how/.test(text) ? 'tracking_help' : 'order_tracking', answer: /how/.test(text) ? 'Sign in and open Orders, then select your order to see its recorded status and available tracking details.' : undefined };
  const serviceSearch = /\b(find|hire|looking|need|search|book)\b/.test(text) && /\b(service|services|courier|delivery|registration)\b/.test(text);
  if (!serviceSearch && /\b(categor(?:y|ies)|departments?|policy|refund|returns?|dispute|shipping|delivery|wallet|payment|paid|register|registration|become|account|posts?|pages?|blogs?|forum|discussion|article|summarize|summarise)\b/.test(text)) {
    const topic = /refund|returns?/.test(text) ? 'return' : /register|registration|become/.test(text) ? 'vendor' : meaningfulTokens(text).filter(t => !filler.has(t)).join(' ');
    return { intent: 'knowledge', knowledge: topic };
  }
  const parsed = parseDiscoveryFilters(message);
  // Extract money spans BEFORE punctuation normalization so units and thousands
  // separators cannot become catalogue query terms.
  const subject = message.toLowerCase().replace(/(?:under|below|over|above|less than|more than|up to|at least|not more than|max(?:imum)?|min(?:imum)?|₦|ngn)\s*(?:₦|ngn)?\s*[\d,.]+\s*(?:k|m|thousand|million)?\b/g, ' ').replace(/[\d,.]+\s*(?:naira|ngn)\b/g, ' ');
  const subjectText = intentText(subject);
  const detection = detectDiscoveryIntent(message);
  const explicitVendor = /\b(vendor|vendors|seller|sellers|store|who sells)\b/.test(text);
  const explicitProduct = /\b(product|products|buy|shop|shopping|sell)\b/.test(text);
  const explicitService = /\b(service|services|hire|professional|design|somebody|someone|manage my social media)\b/.test(text) || detection.intent === 'SERVICE';
  const query = meaningfulTokens(subjectText)
    .filter(t => !filler.has(t) && !/^\d+$/.test(t) && !['ngn', 'naira', '₦', 'stock', 'instock', 'available', 'cheaper', 'cheapest', 'similar', 'another', 'option', 'service', 'services', 'vendors', 'deliverymode'].includes(t) && !parsed.location?.city?.toLowerCase().split(' ').includes(t)).join(' ');
  const hasSlots = parsed.minPrice != null || parsed.maxPrice != null || !!parsed.location?.city || parsed.availability !== 'any' || /in stock|cheaper|cheapest|similar/.test(text);
  const entitySwitch = !!previous && !query && (explicitVendor || explicitService || explicitProduct) && /instead|rather|actually/.test(text);
  const refinement = !!previous && !query && (hasSlots || entitySwitch);
  const kind = entitySwitch ? explicitVendor ? 'PROVIDER' : explicitService ? 'SERVICE' : 'PRODUCT' : refinement ? previous!.kind : explicitVendor ? 'PROVIDER' : explicitService && !explicitProduct ? 'SERVICE' : previous?.query === '' && !explicitProduct ? previous.kind : 'PRODUCT';
  const state: ConversationState = { ...(refinement ? previous : {}), kind, query: refinement ? previous!.query : query, ...(parsed.availability !== 'any' ? { availability: parsed.availability } : {}), ...(/in stock/.test(text) ? { inStockOnly: true } : {}), ...(/available products|products available/.test(text) ? { availableOnly: true } : {}), ...(parsed.minPrice != null ? { minPrice: parsed.minPrice } : {}), ...(parsed.maxPrice != null ? { maxPrice: parsed.maxPrice } : {}), ...(parsed.location?.city ? { city: parsed.location.city } : {}), ...(/cheapest|cheaper/.test(text) ? { sort: 'price_asc' as const } : {}) };
  if (state.minPrice != null && state.maxPrice != null && state.minPrice > state.maxPrice) return { intent: 'clarify', state: previous, answer: 'The minimum price exceeds the maximum. What price range should I use?' };
  if (/^(it|that|that one|this one|something else|and then)$/.test(text)) return { intent: 'clarify', state: previous, answer: 'Which item or service do you mean, and what would you like to know about it?' };
  if (/near me|nearby|around me/.test(text) && !state.city) return { intent: 'nearby', state, answer: 'Which city or area should I use, and what would you like to find?' };
  if (!previous && !state.query && hasSlots) return { intent: 'clarify', state, answer: 'What product or service should I apply those requirements to?' };
  if (!state.query && /\b(all|every|browse)\b/.test(text) && explicitProduct) return { intent: kind, state };
  if ((!state.query || /^(help me|can you|please|find something)$/.test(state.query)) && kind !== 'SERVICE' && !state.city) return { intent: kind, state, answer: kind === 'PROVIDER' ? 'What is the vendor’s name, or what products or services should they offer?' : 'What products are you looking for? Tell me the item, brand, type or budget.' };
  if (!state.query && kind === 'SERVICE' && !/what services|available|offer/.test(text)) return { intent: kind, state, answer: 'What service do you need? For example, web development, graphic design, marketing or repairs.' };
  if (/\b(cheaper|similar)\b/.test(text) && !previous) return { intent: 'clarify', answer: 'Which item should I compare? Share its name or WMPC link and your budget.' };
  if (/\bgifts?\b/.test(text) && !isGiftCardQuery(text) && !previous) return { intent: 'PRODUCT', state: { kind: 'PRODUCT', query: '' }, answer: 'What does your friend enjoy, and what is your budget?' };
  return { intent: kind, state };
}

export function replayConversation(messages: string[]): ConversationState | undefined {
  let state: ConversationState | undefined;
  for (const message of messages.slice(-12)) state = understand(message, state).state ?? state;
  return state;
}
