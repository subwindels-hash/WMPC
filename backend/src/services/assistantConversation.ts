import { isGiftCardQuery, giftCardSelection, normalizeCatalogueQuery } from './catalogueQuery.js';
import { correctToken, detectDiscoveryIntent, meaningfulTokens, normalizeText, parseDiscoveryFilters, type AvailabilityFilter } from './discoveryIntent.js';

export interface ConversationState { kind: 'PRODUCT' | 'SERVICE' | 'PROVIDER'; query: string; minPrice?: number; maxPrice?: number; city?: string; sort?: 'price_asc'; availability?: AvailabilityFilter; inStockOnly?: boolean; availableOnly?: boolean; productType?: string; currency?: string; denomination?: number; verifiedOnly?: boolean; broaden?: boolean }
/** Unified intent groups (§14): routing decides the group before any retrieval. */
export type AssistantIntentGroup = 'conversation' | 'general_assistance' | 'product_discovery' | 'comparison_pricing' | 'stock_availability' | 'vendor_discovery' | 'service_discovery' | 'booking_digital' | 'checkout_payments' | 'shipping_tracking' | 'returns_disputes' | 'account_navigation' | 'vendor_onboarding' | 'website_content' | 'safety_reviews' | 'clarification';
export interface ConversationDecision { intent: string; answer?: string; state?: ConversationState; knowledge?: string; group?: AssistantIntentGroup }
/** The assistant's immediately preceding message, when the client/session supplies it.
 * Short replies ("yes", "sure", "no") are only meaningful against this text. */
export interface ConversationContext { lastAssistantMessage?: string }
export interface ConversationTurn { role: 'user' | 'assistant'; text: string }

const ACKNOWLEDGEMENTS = new Set(['ok', 'okay', 'alright', 'all right', 'got it', 'understood', 'cool', 'great', 'perfect', 'nice', 'fine', 'noted', 'sounds good', 'that works', 'awesome', 'lovely', 'k', 'kk']);
const AFFIRMATIONS = new Set(['yes', 'yeah', 'yep', 'yup', 'sure', 'of course', 'go ahead', 'please do', 'yes please', 'definitely', 'absolutely', 'certainly']);
const NEGATIONS = new Set(['no', 'nope', 'nah', 'not now', 'not really', 'no thanks', 'no thank you', 'never mind', 'nevermind']);

/** A pending assistant question is a yes/no question only when it is phrased as one. */
export function isYesNoQuestion(text?: string): boolean {
  const value = String(text ?? '').trim();
  if (!value.endsWith('?')) return false;
  // Only the final question counts, and it must be phrased as a yes/no
  // question (auxiliary-verb first or an explicit "would you like…?" offer).
  // Wh-questions ("What products…?") cannot be answered with yes/no.
  const before = value.slice(0, -1);
  const sentenceStart = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('\n')) + 1;
  const question = before.slice(sentenceStart).trim().toLowerCase();
  return /^(would|do|does|did|can|could|shall|should|is|are|was|were|have|has|will)\b/.test(question)
    || /\b(would you like|do you want|shall i|should i|can i|may i)\b/.test(question);
}

const CAPABILITY_CHALLENGE = /^(is that all( you(ve| have)? got| you can do| there is)?|is that it|is this all( you(ve| have)? got| you can do)?|(?:can t|cant) you do better|can you (do|be) better|can you do more( than (this|that))?|do more than (this|that))$/;
const DISSATISFACTION = /^((that s|thats|that is|that) not what i (asked|meant|wanted)|not what i (asked|meant|wanted)|(you re|youre|you are|you) not (understanding|getting) me|you misunderstood( me)?|(that s|thats|that is|that) not helpful|not helpful|this is not helpful|(that s|thats|that is|that) (wrong|useless|rubbish|terrible)|wrong answer|stop repeating( yourself)?|why do you keep repeating( yourself)?|you keep repeating( yourself)?|you( re| are)? repeating yourself)$/;
const RETRY_REQUEST = /^(try again|retry( that| it)?|search again|do (it|that) again|run (it|that) again|repeat (the |that )?search|go again)$/;
const MORE_OPTIONS = /^((give|show|get|find|bring)( me)? (more|other|different|additional) (options|choices|alternatives|results|ones)|more (options|choices|alternatives|results)|show more|i (need|want) more( options)?|more please)$/;
const IMPROVEMENT = /^(be (more )?helpful|do better|i need something better|something better|give me (a )?better (answer|options|results)|better (answer|options|results))$/;

const CAPABILITY_ANSWER = 'Not at all! 😊 I can help you find products, compare prices, discover vendors and professional services, answer questions about WMPC, explain how to place orders, and help with delivery and account issues. What would you like me to help you with?';

/**
 * Conversational feedback & challenges. The user is talking ABOUT the
 * assistant's last response, not naming a product — classifying these as
 * searches is what produced the repeated "no matching product" loop.
 *
 * Two of these are executable in context rather than pure conversation:
 *  • "more options" re-runs the preserved search with filters relaxed
 *    (`broaden`) so the user can get a genuinely wider result set;
 *  • "try again" re-runs the preserved search unchanged, but only when
 *    the user explicitly asks for a retry.
 * Everything else is answered conversationally, using the previous
 * assistant message to avoid repeating the very response being challenged.
 */
export function classifyFeedback(text: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision | undefined {
  const last = context?.lastAssistantMessage ?? '';
  const lastWasEmptySearch = /couldn.t find a matching|did not find a matching/i.test(last);
  const lastWasFeedbackAnswer = /Not at all!|I can do more than search|start (again|fresh)|stop repeating/i.test(last);

  if (MORE_OPTIONS.test(text)) {
    if (previous?.query) return { intent: 'more_options', group: previous.kind === 'SERVICE' ? 'service_discovery' : previous.kind === 'PROVIDER' ? 'vendor_discovery' : 'product_discovery', state: { ...previous, broaden: true, minPrice: undefined, maxPrice: undefined, city: undefined, inStockOnly: undefined } };
    return { intent: 'more_options', group: 'conversation', state: previous, answer: 'Of course — more options for what? Tell me the product, service or vendor you’re considering and I’ll widen the search.' };
  }
  if (RETRY_REQUEST.test(text)) {
    if (previous?.query) return { intent: 'retry_request', group: 'conversation', state: previous };
    return { intent: 'retry_request', group: 'conversation', state: previous, answer: 'Of course. Tell me what you’d like me to retry — for example the product name or question — and I’ll run it again.' };
  }
  if (IMPROVEMENT.test(text) || (CAPABILITY_CHALLENGE.test(text) && !lastWasEmptySearch && !lastWasFeedbackAnswer)) {
    if (previous?.query && IMPROVEMENT.test(text)) return { intent: 'improvement_request', group: 'conversation', state: previous, answer: `Understood — let’s aim for something better than the last results for “${previous.query}”. What matters most to you: a lower price, a higher rating, a particular brand, or something different? Tell me and I’ll refine the search with that in mind.` };
    return { intent: 'capability_challenge', group: 'conversation', state: previous, answer: CAPABILITY_ANSWER };
  }
  if (CAPABILITY_CHALLENGE.test(text) || DISSATISFACTION.test(text) || IMPROVEMENT.test(text)) {
    if (lastWasFeedbackAnswer) {
      // The user is repeating the challenge because the last reply already
      // was the capability/feedback answer. Do not serve it a second time:
      // acknowledge the repetition itself and hand control back concretely.
      return { intent: 'dissatisfaction', group: 'conversation', state: previous, answer: 'You’re right to call that out — I repeated myself, and I’m sorry. Let’s start fresh: tell me in one sentence what you’d like, for example “a phone under ₦200,000”, “a plumber in Lagos”, or “help with my order”, and I’ll act on that directly.' };
    }
    if (lastWasEmptySearch || /not what i|misunderstood|not understanding/i.test(text)) {
      return { intent: 'dissatisfaction', group: 'conversation', state: previous, answer: `Sorry about that${previous?.query ? ` — searching only for an exact name like “${previous.query}” was too narrow` : ''}. I can do more than search for exact product names. Tell me what you’re trying to find — a description, category, brand or budget — and I’ll search relevant WMPC listings and suggest alternatives where available. I won’t claim anything exists until the catalogue has actually been searched.` };
    }
    return { intent: 'dissatisfaction', group: 'conversation', state: previous, answer: 'You’re right — sorry about that. Let me fix it: tell me in your own words what you were hoping for, and I’ll approach it differently this time rather than repeating the last answer.' };
  }
  return undefined;
}

/**
 * Classify a purely conversational message (greeting, acknowledgement,
 * thanks, or a yes/no answer to the assistant's pending question).
 * Returns undefined for anything carrying a real request, so those messages
 * continue to intent/retrieval routing. This is checked BEFORE any search:
 * an acknowledgement must never become a catalogue query.
 */
export function classifyConversational(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision | undefined {
  const text = intentText(message);
  if (/^(?:(?:hey|hi|hello) )?(?:how are you(?: doing)?|how you doing|whats up)$/.test(text) || /^(how are you( doing)?|how you doing|whats up)$/.test(text)) return { intent: 'casual', answer: 'I’m doing well, thank you for asking! How can I help you today?', state: previous };
  if (/^(hello|hi|hey|hiya|helo|hii|good morning|good afternoon|good evening)( there| everyone)?$/.test(text)) return { intent: 'greeting', answer: 'Hello! 👋 Welcome to WMPC. I can help you find products, services and vendors, or answer marketplace questions.', state: previous };
  if (/^(thank you|thanks|thankyou|thanks a lot|thanks so much|many thanks|thank you so much|thank you very much)( so much| very much)?$/.test(text)) return { intent: 'thanks', answer: 'You’re welcome! Let me know if you need help finding anything on WMPC.', state: previous };
  if (/^(goodbye|bye|see you later)$/.test(text)) return { intent: 'farewell', answer: 'Goodbye! Come back whenever you need help.', state: previous };
  if (ACKNOWLEDGEMENTS.has(text)) return { intent: 'acknowledgement', group: 'conversation', answer: 'Alright! 😊 Is there anything else I can help you with?', state: previous };
  if (text === 'maybe' || text === 'perhaps' || text === 'not sure' || text === 'i am not sure' || text === 'im not sure' || text === 'i m not sure') {
    return { intent: 'uncertain_response', group: 'conversation', state: previous, answer: context?.lastAssistantMessage ? 'That’s okay — take your time. If you’d like, tell me a little more about what you need and I’ll narrow it down with you.' : 'Of course. What would you like help with?' };
  }
  if (/^(i (do not|dont|don t) understand|i am confused|im confused|can you explain( that| this| it)?|explain that|what do you mean|what does that mean|please explain)$/.test(text)) {
    const point = context?.lastAssistantMessage?.replace(/\s+/g, ' ').split(/(?<=[.!?])\s/)[0]?.slice(0, 220);
    return { intent: 'explanation_request', group: 'conversation', state: previous, answer: point ? `Sorry about that — let me put it more simply. The main point was: ${point} Tell me which part is unclear and I’ll walk through it step by step.` : 'Sorry about that. Tell me what you’d like me to explain — for example a product, an order, a payment, or how a WMPC feature works — and I’ll walk through it step by step.' };
  }
  if (/^(can you help me with something else|help me with something else|something else|i need help with something else|another question)$/.test(text)) {
    return { intent: 'help_other', group: 'general_assistance', answer: 'Of course! What else can I help you with — finding a product, service or vendor, an order, a payment, or using your account?' };
  }
  if (/^(youre welcome|you re welcome|you are welcome|no problem|anytime)$/.test(text)) return { intent: 'casual', group: 'conversation', answer: '😊 Is there anything else I can help you with today?', state: previous };
  // Feedback about the assistant itself (challenges, dissatisfaction,
  // corrections, retries, "more/better") is conversation — it must be
  // handled here, before any of it can fall through to catalogue search.
  const feedback = classifyFeedback(text, previous, context);
  if (feedback) return feedback;
  if (AFFIRMATIONS.has(text) || NEGATIONS.has(text)) {
    const affirmative = AFFIRMATIONS.has(text);
    const pending = context?.lastAssistantMessage;
    if (pending && !isYesNoQuestion(pending)) {
      // The assistant asked an open question (e.g. "What products are you
      // looking for?") — yes/no cannot answer it, so keep asking, in context.
      return { intent: 'clarify', state: previous, answer: affirmative ? 'Great — tell me a little more: a name, type or budget, and I’ll take it from there.' : 'No problem. Tell me what you would like instead, and I’ll help with that.' };
    }
    if (pending && isYesNoQuestion(pending)) {
      if (!affirmative) return { intent: 'negative_response', state: previous, answer: 'Alright! 😊 Let me know whenever you need help with anything on WMPC.' };
      // Affirmative answer to the assistant's offer: continue that thread
      // instead of launching a fresh, unrelated search for "yes"/"sure".
      if (/\b(another|different) (product|name|item)|similar categor|explore\b/i.test(pending)) return { intent: 'affirmative_response', state: previous, answer: 'Great — tell me another product name, or name a category you’d like to explore.' };
      if (/\bcheaper|lower.price|price\b/i.test(pending) && previous) return { intent: 'affirmative_response', state: { ...previous, sort: 'price_asc' } };
      return { intent: 'affirmative_response', state: previous, answer: previous ? `Great — let’s continue with ${previous.query}. Tell me any preference (budget, location or rating), or say “show me cheaper ones”.` : 'Great! What would you like me to help you with?' };
    }
    return { intent: affirmative ? 'affirmative_response' : 'negative_response', state: previous, answer: affirmative ? 'Alright! What would you like help with?' : 'Alright! 😊 Let me know whenever you need help with anything on WMPC.' };
  }
  return undefined;
}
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

interface SupportTopic { patterns: RegExp[]; intent: string; group: AssistantIntentGroup; knowledge: string }
/**
 * Everyday support topics → the published WMPC help/policy corpus.
 * This classifies the TOPIC only; the answer text itself is retrieved from
 * actual published WMPC articles (assistantKnowledge), never written here.
 * Order matters: specific problem reports precede generic how-to topics,
 * and all of these precede catalogue discovery so a support question is
 * never mistaken for a product named "refund" or "delivery".
 */
const SUPPORT_TOPICS: SupportTopic[] = [
  { intent: 'order_issue', group: 'returns_disputes', knowledge: 'missing delayed damaged deliveries not delivered', patterns: [/\b(order|package|parcel|delivery|item).*(delayed|late|missing|damaged|broken|wrong|not arrived|not delivered|never arrived)\b/, /\b(received|got).*(wrong|damaged|broken|different)\b/, /\bpart of my order.*missing\b/, /\btracking.*(not updating|stuck|not moving)\b/, /\bvendor (did not|didnt|has not|hasnt) deliver\b/, /\b(different from|not as) (its |the )?description\b/] },
  { intent: 'dispute_guidance', group: 'returns_disputes', knowledge: 'refunds disputes payment support resolution', patterns: [/\b(open|raise|start|file).*(dispute|complaint|case)\b/, /\bdispute\b.*\b(how|what|where)\b/, /\bseller refuses.*refund\b/, /\bhow do i contact customer support\b/, /\bcontact (customer )?support\b/] },
  { intent: 'returns_guidance', group: 'returns_disputes', knowledge: 'cancelling orders return eligibility refund exchange', patterns: [/\b(return|exchange|send back)\b/, /\brefund\b.*\b(how long|when|take|status|policy)\b/, /\bhow long.*refund\b/, /\bcan i get a refund\b/, /\b(get|receive|request).*refund\b/] },
  { intent: 'order_cancellation', group: 'returns_disputes', knowledge: 'cancelling orders return eligibility', patterns: [/\bcancel.*(my |the )?order\b/, /\bcan i cancel\b/] },
  { intent: 'payment_problem', group: 'checkout_payments', knowledge: 'payment confirmation failed payments declined', patterns: [/\bpayment.*(fail|failed|declined|pending|error|charged twice|double charged)\b/, /\bcharged twice\b/, /\bpaid but.*(order|missing|not|no)\b/, /\bwhy.*charged\b/] },
  { intent: 'checkout_guidance', group: 'checkout_payments', knowledge: 'placing orders checkout payment methods', patterns: [/\b(place|placing|complete|make).*(order|checkout|purchase)\b/, /\bhow.*(checkout|place an order|buy this|complete my purchase)\b/, /\bpayment methods\b/, /\bpay.*(wallet|card|transfer|bank)\b/, /\bcan i pay\b/, /\b(coupon|promo code|voucher|invoice|receipt)\b.*\b(how|use|get|where|can|apply)\b/, /\bhow.*(coupon|invoice|receipt)\b/, /\b(how|can|where|do).*(coupon|promo code|voucher)\b/, /\bnegotiat.*price\b/, /\b(special offers?|discounts?|deals?)\b.*\b(any|available|have|there)\b/, /\b(is there|any|have).*(discount|special offer|deal)\b/] },
  { intent: 'wallet_guidance', group: 'checkout_payments', knowledge: 'understanding balance transactions wallet top up', patterns: [/\b(add money|top ?up|fund).*(wallet)?\b/, /\bwallet\b.*\b(balance|add|top|fund|how)\b/, /\bhow.*wallet\b/] },
  { intent: 'shipping_guidance', group: 'shipping_tracking', knowledge: 'shipping options delivery estimates courier', patterns: [/\b(how long|how much).*(delivery|shipping|deliver)\b/, /\bdo you deliver\b/, /\bdeliver to my\b/, /\bshipping (cost|fee|price|options)\b/, /\bdelivery.*(included|fee|cost|charge)\b/, /\b(change|update).*delivery address\b/, /\b(collect|pick ?up).*(order|instead|myself)\b/, /\bcontact.*(seller|vendor).*delivery\b/] },
  { intent: 'vendor_fees', group: 'vendor_onboarding', knowledge: 'vendor commissions payouts settlement fees earnings', patterns: [/\b(seller fees?|commission|commissions|payout|withdraw.*earnings|earnings|settlement)\b/] },
  { intent: 'vendor_listings', group: 'vendor_onboarding', knowledge: 'adding managing product listings inventory upload images prices', patterns: [/\b(list|add|upload|create).*(product|listing|service).*(sell|store|vendor|marketplace)?\b.*/, /\bhow.*(list a product|add a service|upload product images|set.*prices?|manage inventory)\b/, /\bmanage (my )?inventory\b/, /\bset my prices?\b/] },
  { intent: 'vendor_orders', group: 'vendor_onboarding', knowledge: 'managing orders customer enquiries fulfil invoice', patterns: [/\bhow.*(receive orders|send an invoice|fulfil|fulfill)\b/, /\binvoice.*customer\b/, /\bvendor support\b/, /\bcontact vendor support\b/] },
  { intent: 'vendor_onboarding', group: 'vendor_onboarding', knowledge: 'opening vendor store sell onboarding become seller register business', patterns: [/\b(become|becoming|register|start|open|join).*vendor\b/, /\bbecome a (seller|vendor)\b/, /\bregister my business\b/, /\bhow.*sell on wmpc\b/, /\bsell on wmpc\b/, /\bbecome.*seller\b/] },
  { intent: 'account_support', group: 'account_navigation', knowledge: 'updating account information password recovery profile email', patterns: [/\bforgot.*password\b/, /\bpassword.*(forgot|reset|recover)\b/, /\b(change|update).*(email|profile|account|phone|details)\b/, /\bcreate.*account\b/, /\bsign ?up\b/, /\bregister.*account\b/, /\b(language|currency).*(change|switch|set)\b/, /\bchange my (language|currency)\b/, /\b(log ?out|sign ?out)\b/, /\bnotifications?\b.*\b(see|where|manage|view)\b/, /\bwishlist\b.*\b(manage|see|where|view)\b/, /\bdigital library\b/] },
  { intent: 'safety_reviews', group: 'safety_reviews', knowledge: 'comparing products vendors reviews ratings verification trust', patterns: [/\b(check|see|view|read|leave|write|give)\b.*\b(reviews?|ratings?)\b/, /\bhow.*(leave|write|give).*review\b/, /\b(vendor|seller)\b.*\bverified\b/, /\b(genuine|authentic|real|fake)\b/, /\bcan i trust\b/] },
  { intent: 'safety_reviews', group: 'safety_reviews', knowledge: 'reporting suspicious listings vendors fraud report', patterns: [/\b(report|fraud|scam|suspicious|counterfeit)\b/, /\bpay outside wmpc\b/, /\boutside (the )?(platform|wmpc|app)\b.*\bpay\b/, /\b(genuine|authentic|original|fake)\b.*\b(product|item|this)\b/, /\bis this (product|item) (genuine|real|authentic)\b/, /\b(trust|trusted|verified|reviews?|ratings?)\b.*\b(vendor|seller|check|know|see|leave|write)\b/, /\bhow.*(leave|write|give).*review\b/, /\bverified vendor\b.*\b(check|know|how)\b/, /\b(vendor|seller)\b.*\bverified\b/, /\b(check|see|view|read)\b.*\b(reviews?|ratings?)\b/] },
  { intent: 'booking_digital', group: 'booking_digital', knowledge: 'booking services appointments reschedule schedule', patterns: [/\b(book|booking|reschedule|schedule).*(appointment|service|session|slot|booking)\b/, /\bhow.*book.*appointment\b/, /\bappointment\b.*\b(how|book|where)\b/] },
  { intent: 'digital_access', group: 'booking_digital', knowledge: 'accessing purchased downloads digital library download', patterns: [/\bdownload.*(digital|purchase|bought|course|file)\b/, /\bhow.*download\b/, /\baccess.*(my )?(course|download|digital)\b/] },
  { intent: 'tickets_courses', group: 'booking_digital', knowledge: 'accessing courses tickets events subscription', patterns: [/\b(event ticket|my ticket|course|masterclass|subscription)\b.*\b(where|access|expire|expires|when|find|see)\b/, /\bwhen.*subscription.*expir/, /\b(where|when|how)\b.*\b(event ticket|my ticket|course|masterclass|subscription)\b/] },
];

export function classifySupportTopic(rawText: string, previous?: ConversationState): ConversationDecision | undefined {
  // intentText() may pluralize nouns toward its vocabulary (vendor→vendors,
  // deliver→delivery); match topics against a de-pluralized form so those
  // corrections cannot break word-boundary patterns.
  const text = rawText.replace(/\b(vendors|products|services|orders|payments|tickets|courses|listings|items|appointments|subscriptions|downloads|reviews|fees|commissions|payouts)\b/g, match => match.slice(0, -1)).replace(/\bdelivery to\b/g, 'deliver to');
  if (/^(find|show|search|list|get|browse)\b/.test(text) && /\b(vendor|vendors|seller|sellers|store|stores)\b/.test(text)) return undefined;
  for (const topic of SUPPORT_TOPICS) {
    if (topic.patterns.some(pattern => pattern.test(text))) return { intent: topic.intent, group: topic.group, knowledge: topic.knowledge, state: previous };
  }
  // Questions about a specific, not-yet-identified item ("this one"): with a
  // live search context they refine that search; without one we ask which
  // item — we never guess stock, price, colour or size.
  if (/\b(this|that|it)\b/.test(text) && /\b(stock|available|colour|color|size|price|cost|discount|delivery included|buy.*today|cheaper alternative|similar)\b/.test(text)) {
    if (/\b(colour|color|size)\b/.test(text) && /\b(different|another|other)\b/.test(text)) return { intent: 'product_variant', group: 'stock_availability', state: previous, answer: 'I can check variants shown on the listing. Please share the product name or its WMPC link and the colour or size you want, and I’ll look at the actual listing details.' };
    if (previous?.query) return { intent: 'product_question', group: 'stock_availability', state: previous };
    return { intent: 'product_question', group: 'stock_availability', answer: 'Which product do you mean? Share its name or WMPC link and I’ll check the actual listing for you.' };
  }
  if (/\bmessage.*(vendor|seller)\b|\bcontact.*(vendor|seller)\b|\bask.*(vendor|seller).*(question)?\b/.test(text)) {
    return { intent: 'vendor_contact', group: 'vendor_discovery', answer: 'Open the vendor’s store or the product listing and use the contact/message option shown there, if the vendor offers one. Please keep payment and order communication inside WMPC so your purchase stays protected. Which vendor or product is it about?' };
  }
  return undefined;
}

/** Intent and slot resolution are separate from retrieval. Client state is never authority for private data. */
export function understand(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision {
  const text = intentText(message);
  // Conversation first: greetings, acknowledgements, thanks and contextual
  // yes/no answers are NOT searches and must never reach catalogue retrieval.
  const conversational = classifyConversational(message, previous, context);
  if (conversational) return conversational;
  if (/^(please help me|can you help me|help|what can you do)$/.test(text)) return { intent: 'help', answer: 'I can help find products, professional services or vendors, and guide you to order and account support. What would you like help with?', state: previous };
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
  const support = classifySupportTopic(text, previous);
  if (support) return support;
  // Comparison / recommendation against a live search context (§4). Facts
  // come from the rerun catalogue search; nothing about durability, quality
  // or reviews is asserted beyond what listings themselves carry.
  if (previous?.query && /\b(which one|compare|comparison|difference between|better value|cheaper alternative|alternatives?|similar (products?|items?|options?)|show me similar|more durable)\b/.test(text)) {
    return { intent: 'comparison', group: 'comparison_pricing', state: { ...previous, ...(/\bcheaper\b/.test(text) ? { sort: 'price_asc' as const } : {}) } };
  }
  const whichSubject = text.match(/\bwhich ([a-z][a-z ]*?) (should i buy|is better|do you recommend)\b/);
  if (whichSubject && !/\bbudget|under|below|₦|ngn|\d/.test(text)) {
    const subject = whichSubject[1].replace(/\b(one|product|item)\b/g, '').trim() || 'products';
    return { intent: 'recommendation', group: 'comparison_pricing', state: { kind: 'PRODUCT', query: subject === 'products' ? '' : subject }, answer: `I can help you choose a ${subject}. What’s your budget, and what will you mainly use it for (for example work, school, photos or gaming)?` };
  }
  if (/\bgift\b/.test(text) && /\b(for my|for a|need|want|buy|looking|find)\b/.test(text) && !isGiftCardQuery(text)) {
    return { intent: 'gift_discovery', group: 'product_discovery', state: { kind: 'PRODUCT', query: '' }, answer: 'Lovely! Who is the gift for, what do they enjoy, and what is your budget? I’ll suggest suitable options from WMPC.' };
  }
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
  // A same-subject refinement ("Samsung phones" after phones under ₦200k)
  // keeps the accumulated filters; a genuinely new subject resets them.
  const headOf = (value: string) => value.split(' ').filter(Boolean).at(-1)?.replace(/s$/, '');
  const sameSubject = !!previous?.query && !!query && headOf(query) === headOf(previous.query);
  const state: ConversationState = { ...(refinement || sameSubject ? previous : {}), kind, query: refinement ? previous!.query : query, ...(parsed.availability !== 'any' ? { availability: parsed.availability } : {}), ...(/in stock/.test(text) ? { inStockOnly: true } : {}), ...(/available products|products available/.test(text) ? { availableOnly: true } : {}), ...(parsed.minPrice != null ? { minPrice: parsed.minPrice } : {}), ...(parsed.maxPrice != null ? { maxPrice: parsed.maxPrice } : {}), ...(parsed.location?.city ? { city: parsed.location.city } : {}), ...(/cheapest|cheaper/.test(text) ? { sort: 'price_asc' as const } : {}), ...(explicitVendor && /\b(trusted|verified|reputable)\b/.test(text) ? { verifiedOnly: true } : {}) };
  if (state.minPrice != null && state.maxPrice != null && state.minPrice > state.maxPrice) return { intent: 'clarify', state: previous, answer: 'The minimum price exceeds the maximum. What price range should I use?' };
  if (/^(it|that|that one|this one|something else|and then)$/.test(text)) return { intent: 'clarify', state: previous, answer: 'Which item or service do you mean, and what would you like to know about it?' };
  if (/near me|nearby|around me/.test(text) && !state.city) return { intent: 'nearby', state, answer: 'Which city or area should I use, and what would you like to find?' };
  if (!previous && !state.query && hasSlots) return { intent: 'clarify', state, answer: 'What product or service should I apply those requirements to?' };
  if (!state.query && /\b(all|every|browse)\b/.test(text) && explicitProduct) return { intent: kind, state };
  if ((!state.query || /^(help me|can you|please|find something)$/.test(state.query)) && kind !== 'SERVICE' && !state.city) return { intent: kind, state, answer: kind === 'PROVIDER' ? 'What type of vendor are you looking for, or what products or services do you want them to offer?' : 'Of course! What products are you looking for? You can tell me the item, brand, or your budget, and I’ll help you find suitable options on WMPC.' };
  if (!state.query && kind === 'SERVICE' && !/what services|available|offer/.test(text)) return { intent: kind, state, answer: 'What service do you need? For example, web development, graphic design, marketing or repairs.' };
  if (/\b(cheaper|similar)\b/.test(text) && !previous) return { intent: 'clarify', answer: 'Which item should I compare? Share its name or WMPC link and your budget.' };
  if (/\bgifts?\b/.test(text) && !isGiftCardQuery(text) && !previous) return { intent: 'gift_discovery', group: 'product_discovery', state: { kind: 'PRODUCT', query: '' }, answer: 'Lovely! Who is the gift for, what do they enjoy, and what is your budget?' };
  return { intent: kind, group: kind === 'PRODUCT' ? 'product_discovery' : kind === 'SERVICE' ? 'service_discovery' : 'vendor_discovery', state };
}

export function replayConversation(messages: string[]): ConversationState | undefined {
  return replayConversationTurns(messages.map(text => ({ role: 'user' as const, text })));
}

/**
 * Replay a role-tagged transcript. Assistant turns are never treated as user
 * requests; they are retained only so a following "yes"/"sure"/"no" can be
 * interpreted as an answer to the question the assistant actually asked.
 * Conversational user turns preserve (never reset or replace) the active
 * search state.
 */
export function replayConversationTurns(turns: ConversationTurn[]): ConversationState | undefined {
  let state: ConversationState | undefined;
  let lastAssistantMessage: string | undefined;
  for (const turn of turns.slice(-24)) {
    if (turn.role === 'assistant') { lastAssistantMessage = turn.text; continue; }
    state = understand(turn.text, state, { lastAssistantMessage }).state ?? state;
  }
  return state;
}

/** The assistant message a new user reply is responding to, if any. */
export function lastAssistantMessageIn(turns: ConversationTurn[]): string | undefined {
  return [...turns].reverse().find(turn => turn.role === 'assistant')?.text;
}
