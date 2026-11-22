import { aliasTokens } from './searchAlias.service.js';
import { isGiftCardQuery, giftCardSelection, normalizeCatalogueQuery } from './catalogueQuery.js';
import { detectCartIntent } from './assistantCart.js';
import { classifySiteQuestion, type SiteMatch } from './siteKnowledge.service.js';
import { classifyServiceQuestion, type PlannedService } from './serviceCatalogue.js';
import { correctToken, detectDiscoveryIntent, meaningfulTokens, normalizeText, parseDiscoveryFilters, type AvailabilityFilter } from './discoveryIntent.js';

export interface ConversationState { kind: 'PRODUCT' | 'SERVICE' | 'PROVIDER'; query: string; /** The website page the conversation is currently about (`/creator`). Carries informational questions into their follow-ups so the user never repeats the page name. */ siteEntity?: string; /** Published digital service slug carried into follow-up questions. */ serviceEntity?: string; minPrice?: number; maxPrice?: number; city?: string; /** Where it must be DELIVERED (distinct from `city`, which filters vendor location). */ deliveryCity?: string; sort?: 'price_asc' | 'rating'; availability?: AvailabilityFilter; inStockOnly?: boolean; availableOnly?: boolean; productType?: string; currency?: string; denomination?: number; verifiedOnly?: boolean; broaden?: boolean; /** Bounded number of evidence-backed comparison candidates. */ comparisonLimit?: number; /** Explicit brand when it is outside the built-in vocabulary. */ brand?: string; /** Thread-local removals must not be restored by preference defaults. */ clearedPreferences?: Array<'city' | 'maxPrice' | 'verifiedOnly'>; excludedTerms?: string[]; selectedListingUrls?: string[]; excludedListingUrls?: string[]; requestedSpecs?: string[] }
/** Unified intent groups (§14): routing decides the group before any retrieval. */
export type AssistantIntentGroup = 'conversation' | 'general_assistance' | 'product_discovery' | 'comparison_pricing' | 'stock_availability' | 'vendor_discovery' | 'service_discovery' | 'booking_digital' | 'checkout_payments' | 'shipping_tracking' | 'returns_disputes' | 'account_navigation' | 'vendor_onboarding' | 'website_content' | 'safety_reviews' | 'clarification';
export interface ConversationDecision { intent: string; answer?: string; state?: ConversationState; knowledge?: string; group?: AssistantIntentGroup;
  /** Set when the question is about the WEBSITE (page, section, feature, category, navigation) and must be answered from site content, never a catalogue search. */
  site?: SiteMatch;
  /** Set when the question is about a published digital service (Airtime, Bulk SMS, eSIM…). */
  service?: PlannedService;
  /** The other half of a mixed request ("find shoes and track my order"). The
   *  primary half is answered in full; this one is answered as a short follow-up. */
  secondary?: ConversationDecision }
/** The assistant's immediately preceding message, when the client/session supplies it.
 * Short replies ("yes", "sure", "no") are only meaningful against this text. */
export interface ConversationContext { lastAssistantMessage?: string; currentListingUrl?: string }
export interface ConversationTurn { role: 'user' | 'assistant'; text: string }

const PRICE_DISSATISFACTION = /\b(too expensive|too pricey|too much|can'?t afford|cannot afford|out of my budget|over (my |the )?budget|that'?s (a lot|expensive)|pricey)\b/i;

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
 *  • "more options" checks more listings while keeping the user’s budget,
 *    location and availability requirements (`broaden` raises the result limit);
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
    if (previous?.query) return { intent: 'more_options', group: previous.kind === 'SERVICE' ? 'service_discovery' : previous.kind === 'PROVIDER' ? 'vendor_discovery' : 'product_discovery', state: { ...previous, broaden: true } };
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

/**
 * Question scaffolding and conversational glue.
 *
 * These words are never a catalogue subject. Leaving them in produced queries
 * like "are" ("who are you"), "is" ("what is wmpc") and "ok so" ("ok so what
 * about Lagos"), which were then sent to the product index as a real search and
 * came back as "couldn't find a matching product". Stripping them BEFORE the
 * subject is derived is what turns those turns into refinement or clarification
 * instead of a nonsense catalogue lookup.
 */
const SCAFFOLD_WORDS = 'is are was were be been being did done doing has had having when where why who whom whose which how ok okay alright so then than meant mean means said says saying ask asked asking speak talking talk person human robot bot customer support complaint complain actually really very much many u r hey hi hello good morning afternoon evening'.split(' ');
for (const word of SCAFFOLD_WORDS) filler.add(word);

/** Words that describe a variant of the CURRENT subject, not a new subject. */
const ATTRIBUTE_WORDS = new Set([
  'black', 'white', 'red', 'blue', 'green', 'gold', 'golden', 'silver', 'grey', 'gray', 'brown', 'pink', 'purple',
  'yellow', 'orange', 'beige', 'navy', 'colour', 'color', 'colours', 'colors', 'size', 'sizes', 'small', 'medium',
  'large', 'xl', 'xxl', 'big', 'slim', 'new', 'used', 'refurbished', 'original', 'genuine', 'cheap', 'cheaper',
  'cheapest', 'affordable', 'premium', 'budget', 'one', 'ones', 'that', 'this', 'these', 'those', 'other',
]);

/**
 * Messages that are ABOUT the assistant or about WMPC itself. They are not
 * catalogue searches and must never be answered by one.
 */
const ASSISTANT_IDENTITY = /^(?:who|what) (?:are|r) (?:you|u)\b|\bare you (?:a |an )?(?:robot|bot|human|person|ai|real|chatbot|machine)\b|\bwhat(?:'s|s| is) your name\b|\bwhat are you\b/i;
const PLATFORM_INFO = /\b(?:what|whats|what's) (?:is|does) (?:wmpc|windels|the windels marketplace)\b|\bwhat does (?:wmpc|windels) do\b|\btell me about (?:wmpc|windels|the marketplace)\b|\babout (?:wmpc|windels)\b|\bwho owns (?:wmpc|windels)\b|\bis (?:wmpc|windels) (?:legit|real|safe|a scam)\b/i;
const HUMAN_HANDOFF = /\b(?:speak|talk|chat|connect|get through|be transferred)\b[^.]{0,35}\b(?:human|agent|person|someone|somebody|representative|support team|customer (?:care|service|support|agent|representative|executive)|live (?:chat|support))\b|\b(?:raise|file|log|make|submit|open)\b[^.]{0,25}\b(?:complaint|ticket|case)\b[^.]{0,25}\b(?:human|agent|support|customer care)?\b|\bi (?:want to|would like to|need to) (?:complain|escalate|speak to someone)\b/i;
const ACCOUNT_DATA_QUESTION = /\b(?:what|which|how many|list|show)\b[^.]{0,40}\b(?:did|have|do)\s+i\s+(?:buy|order|purchase|book)\b|\b(?:show|list|see|view|open)\b[^.]{0,25}\bmy\b[^.]{0,25}\b(?:orders?|purchases?|bookings?|refunds?|payments?|wallet|balance)\b|\bmy (?:order|purchase|booking|refund|payment|wallet)\b[^.]{0,20}\b(?:history|balance|status|list)\b|\bhow much (?:is|do i have|have i got) (?:in )?my (?:wallet|balance)\b|\bwhat(?:'s| is) my (?:wallet )?(?:balance|order status)\b|\bwhere (?:are|is) my (?:bookings?|appointments?)\b/i;
const MONEY_MOVEMENT_REQUEST = /\b(?:send|transfer|remit|pay|cash out|withdraw|top ?up|fund|credit|debit|deduct|refund)\b[^.]{0,40}(?:₦|ngn|naira|\d|money|funds|wallet|balance|card|bank)\b/i;
const GUIDANCE_FORM = /^(?:how|can|could|is it|do i|where|what|when|why|should i)\b|\b(?:how|can) i\b.*\b(?:withdraw|top ?up|send|transfer|pay)\b/i;
const QUESTION_SHAPED = /^(?:what|who|when|where|why|how|is|are|was|were|do|does|did|can|could|will|would|should|may|might|tell me|explain|which)\b/;
const CATALOGUE_AVAILABILITY = /\b(?:do you (?:have|sell|stock|carry|offer)|does (?:wmpc|the marketplace) (?:have|sell)|is there (?:a|an|any)|are there (?:any)|any (?:stock|available)|in stock|how much (?:is|does|for|are)|price of|what(?:'s| is) the price|do you deliver|how long does delivery)\b/i;
const RATINGS_TOPIC = /\b(?:ratings?|reviews?)\b/i;

/** Homework: the correction prefixes that must replace the previous subject. */
const CORRECTION_PREFIX = /^(?:(?:no|nope|nah|sorry|actually|wait)[,.! ]+)?(?:i (?:meant|mean|said|asked for|wanted|was looking for)|i'd like|not that,?|not what i meant[,:]?)\s+(.+)$/i;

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
  { intent: 'payment_problem', group: 'checkout_payments', knowledge: 'payment confirmation failed payments declined', patterns: [/\bpayment.*(fail|failed|declined|pending|error|charged twice|double charged)\b/, /\bchar(?:ge|ged)\b.*\b(twice|double|duplicate|unauthori[sz]ed|wrong)\b/, /\b(duplicate|double|extra|unauthori[sz]ed)\b.*\b(charge|payment|deduction|debit)\b/, /\bcharged twice\b/, /\bpaid but.*(order|missing|not|no)\b/, /\bwhy.*charged\b/, /\bmoney (?:left|debited|deducted).*(?:no order|not received|nothing)\b/] },
  { intent: 'discounts_promotions', group: 'comparison_pricing', knowledge: 'discounts special offers promotions coupons deals', patterns: [/\b(?:any|is there|are there|have you got|do you have)\b[^.]{0,20}\b(?:discounts?|special offers?|promos?|promotions?|deals?|coupons?)\b/, /\b(?:discounts?|promos?|promotions?|deals?|coupons?)\b[^.]{0,20}\b(?:today|now|available|running|active)\b/] },
  { intent: 'checkout_guidance', group: 'checkout_payments', knowledge: 'placing orders checkout payment methods', patterns: [/\b(place|placing|complete|make).*(order|checkout|purchase)\b/, /\bhow.*(checkout|place an order|buy this|complete my purchase)\b/, /\bpayment methods\b/, /\bpay.*(wallet|card|transfer|bank)\b/, /\bcan i pay\b/, /\b(coupon|promo code|voucher|invoice|receipt)\b.*\b(how|use|get|where|can|apply)\b/, /\bhow.*(coupon|invoice|receipt)\b/, /\b(how|can|where|do).*(coupon|promo code|voucher)\b/, /\bnegotiat.*price\b/, /\b(special offers?|discounts?|deals?)\b.*\b(any|available|have|there)\b/, /\b(is there|any|have).*(discount|special offer|deal)\b/] },
  { intent: 'wallet_guidance', group: 'checkout_payments', knowledge: 'understanding balance transactions wallet top up', patterns: [/\b(add money|top ?up|fund).*(wallet)?\b/, /\bwallet\b.*\b(balance|add|top|fund|how)\b/, /\bhow.*wallet\b/] },
  { intent: 'shipping_guidance', group: 'shipping_tracking', knowledge: 'shipping options delivery estimates courier', patterns: [/\b(how long|how much).*(delivery|shipping|deliver)\b/, /\bdelivery (?:time|times|window|estimate|estimates|duration)\b/, /\bhow (?:soon|fast)\b.*\b(deliver|delivery|arrive|ship)\b/, /\bdeliver.*\b(sundays?|weekends?|public holidays?)\b/, /\bdo you deliver\b/, /\bdeliver to my\b/, /\bshipping (cost|fee|price|options)\b/, /\bdelivery.*(included|fee|cost|charge)\b/, /\b(change|update).*delivery address\b/, /\b(collect|pick ?up).*(order|instead|myself)\b/, /\bcontact.*(seller|vendor).*delivery\b/] },
  { intent: 'vendor_fees', group: 'vendor_onboarding', knowledge: 'vendor commissions payouts settlement fees earnings', patterns: [/\b(seller fees?|commission|commissions|payout|withdraw.*earnings|earnings|settlement)\b/] },
  { intent: 'vendor_listings', group: 'vendor_onboarding', knowledge: 'adding managing product listings inventory upload images prices', patterns: [/\b(list|add|upload|create).*(product|listing|service).*(sell|store|vendor|marketplace)?\b.*/, /\bhow.*(list a product|add a service|upload product images|set.*prices?|manage inventory)\b/, /\bmanage (my )?inventory\b/, /\bset my prices?\b/] },
  { intent: 'vendor_orders', group: 'vendor_onboarding', knowledge: 'managing orders customer enquiries fulfil invoice', patterns: [/\bhow.*(receive orders|send an invoice|fulfil|fulfill)\b/, /\binvoice.*customer\b/, /\bvendor support\b/, /\bcontact vendor support\b/] },
  { intent: 'vendor_onboarding', group: 'vendor_onboarding', knowledge: 'opening vendor store sell onboarding become seller register business', patterns: [/\b(become|becoming|register|start|open|join).*vendor\b/, /\bbecome a (seller|vendor)\b/, /\bregister my business\b/, /\bhow.*sell on wmpc\b/, /\bsell on wmpc\b/, /\bbecome.*seller\b/] },
  { intent: 'account_support', group: 'account_navigation', knowledge: 'updating account information password recovery profile email', patterns: [/\bforgot.*password\b/, /\bpassword.*(forgot|reset|recover)\b/, /\b(?:reset|recover|change|update|forgot)\b[^.]{0,25}\bpassword\b/, /\bcan(?:not|'t|not) (?:log|sign) ?in\b/, /\blocked out\b/ , /\b(change|update).*(email|profile|account|phone|details)\b/, /\bcreate.*account\b/, /\bsign ?up\b/, /\bregister.*account\b/, /\b(language|currency).*(change|switch|set)\b/, /\bchange my (language|currency)\b/, /\b(log ?out|sign ?out)\b/, /\bnotifications?\b.*\b(see|where|manage|view)\b/, /\bwishlist\b.*\b(manage|see|where|view)\b/, /\bdigital library\b/] },
  { intent: 'safety_reviews', group: 'safety_reviews', knowledge: 'comparing products vendors reviews ratings verification trust', patterns: [/\b(check|see|view|read|leave|write|give)\b.*\b(reviews?|ratings?)\b/, /\bhow.*(leave|write|give).*review\b/, /\b(vendor|seller)\b.*\bverified\b/, /\b(genuine|authentic|real|fake)\b/, /\bcan i trust\b/] },
  { intent: 'safety_reviews', group: 'safety_reviews', knowledge: 'reporting suspicious listings vendors fraud report', patterns: [/\b(report|fraud|scam|suspicious|counterfeit)\b/, /\bpay outside wmpc\b/, /\boutside (the )?(platform|wmpc|app)\b.*\bpay\b/, /\b(genuine|authentic|original|fake)\b.*\b(product|item|this)\b/, /\bis this (product|item) (genuine|real|authentic)\b/, /\b(trust|trusted|verified|reviews?|ratings?)\b.*\b(vendor|seller|check|know|see|leave|write)\b/, /\bhow.*(leave|write|give).*review\b/, /\bverified vendor\b.*\b(check|know|how)\b/, /\b(vendor|seller)\b.*\bverified\b/, /\b(check|see|view|read)\b.*\b(reviews?|ratings?)\b/] },
  { intent: 'booking_digital', group: 'booking_digital', knowledge: 'booking services appointments reschedule schedule', patterns: [/\b(book|booking|reschedule|schedule).*(appointment|service|session|slot|booking)\b/, /\bhow.*book.*appointment\b/, /\bappointment\b.*\b(how|book|where)\b/] },
  { intent: 'digital_access', group: 'booking_digital', knowledge: 'accessing purchased downloads digital library download', patterns: [/\bdownload.*(digital|purchase|bought|course|file)\b/, /\bhow.*download\b/, /\baccess.*(my )?(course|download|digital)\b/] },
  { intent: 'tickets_courses', group: 'booking_digital', knowledge: 'accessing courses tickets events subscription', patterns: [/\b(event ticket|my ticket|course|masterclass|subscription)\b.*\b(where|access|expire|expires|when|find|see)\b/, /\bwhen.*subscription.*expir/, /\b(where|when|how)\b.*\b(event ticket|my ticket|course|masterclass|subscription)\b/] },
];

/**
 * Delivery speed for the products already in context (§4).
 *
 * "Which delivers fastest to Abuja?" is a question about the current candidate
 * set, not a request for generic shipping guidance, so it keeps the search
 * subject and records the DESTINATION separately from `state.city` (which
 * filters vendors by where they are located — a different question).
 *
 * Deliberately narrow: a shopper complaining about a delivery ("my order never
 * arrived") is an order problem, and must not be turned into a delivery
 * comparison. Likewise this never fires without a product in context — with no
 * candidates there is nothing to compare, and generic guidance is correct.
 */
export function deliveryEstimateDecision(rawText: string, previous?: ConversationState): ConversationDecision | undefined {
  if (!previous?.query) return undefined;
  if (DELIVERY_PROBLEM.test(rawText)) return undefined;
  if (!DELIVERY_ASK.test(rawText)) return undefined;
  const destination = rawText.match(/\b(?:to|in|for|at)\s+([a-z][a-z\s'’-]{2,30}?)(?:\s+(?:please|by|before|on)\b|[?.!,]|$)/i)?.[1]?.trim();
  return { intent: 'delivery_estimate', group: 'shipping_tracking', state: { ...previous, ...(destination ? { deliveryCity: destination } : {}) } };
}

const DELIVERY_ASK = /\b(deliver(?:s|y|ed)?|arrive|arrives|shipping|ship|fastest|quickest|soonest|eta)\b/i;
/** Complaint/diagnosis language about a shipment already in flight. */
const DELIVERY_PROBLEM = /\b(not arrived|never arrived|hasn't arrived|has not arrived|didn't arrive|late|delayed|delay|missing|damaged|lost|stuck|track|tracking|where is|where's|my order|my package|my parcel|my delivery|not delivered|complaint|refund)\b/i;

export function classifySupportTopic(rawText: string, previous?: ConversationState, original?: string): ConversationDecision | undefined {
  // intentText() may pluralize nouns toward its vocabulary (vendor→vendors,
  // deliver→delivery); match topics against a de-pluralized form so those
  // corrections cannot break word-boundary patterns.
  const text = rawText.replace(/\b(vendors|products|services|orders|payments|tickets|courses|listings|items|appointments|subscriptions|downloads|reviews|fees|commissions|payouts)\b/g, match => match.slice(0, -1)).replace(/\bdelivery to\b/g, 'deliver to');
  if (/^(find|show|search|list|get|browse)\b/.test(text) && /\b(vendor|vendors|seller|sellers|store|stores)\b/.test(text)) return undefined;
  // A delivery question about the products in context outranks generic
  // shipping guidance — the shopper wants these items compared, not policy.
  const delivery = deliveryEstimateDecision(original ?? rawText, previous);
  if (delivery) return delivery;
  for (const topic of SUPPORT_TOPICS) {
    if (topic.patterns.some(pattern => pattern.test(text))) return { intent: topic.intent, group: topic.group, knowledge: topic.knowledge, state: previous };
  }
  // Variant options over the candidate set (§6: "select variants").
  // "Do you have these in size 42?" is about the products already on screen, so
  // it keeps the subject and stays answerable from the listings' real
  // `variant_options`. It must beat the generic product_variant canned reply.
  const variantText = original ?? rawText;
  if (previous?.query && /\b(colou?rs?|sizes?|weights?|kilogram|kg|black|white|blue|red|green|brown|grey|gray|silver|gold|pink|purple|orange|yellow|beige|navy)\b/i.test(variantText) && /\b(do you have|is there|are there|available|offer|come in|comes in|have (?:it|them|this|these)|in stock|any)\b/i.test(variantText)) {
    return { intent: 'variant_availability', group: 'stock_availability', state: previous };
  }

  // Questions about a specific, not-yet-identified item ("this one"): with a
  // live search context they refine that search; without one we ask which
  // item — we never guess stock, price, colour or size.
  if (/\b(this|that|it)\b/.test(text) && /\b(stock|available|colour|color|size|price|cost|discount|delivery included|buy.*today|cheaper alternative|similar)\b/.test(text)) {
    if (/\b(colour|color|size)\b/.test(text) && /\b(different|another|other)\b/.test(text)) return { intent: 'product_variant', group: 'stock_availability', state: previous, answer: 'I can check variants shown on the listing. Please share the product name or its WMPC link and the colour or size you want, and I’ll look at the actual listing details.' };
    if (previous?.query) return { intent: 'product_question', group: 'stock_availability', state: previous };
    return { intent: 'product_question', group: 'stock_availability', answer: 'Which product do you mean? Share its name or WMPC link and I’ll check the actual listing for you.' };
  }
  if (/\b(warranty|guarantee|guaranteed|refundable|authentic|original sealed)\b/.test(text) && /\b(is|does|has|comes|come|include|included|cover)\b/.test(text)) {
    if (previous?.query) return { intent: 'product_question', group: 'stock_availability', state: previous };
    return { intent: 'product_question', group: 'stock_availability', answer: 'Which product do you mean? Share its name or WMPC link and I’ll check the listing for the warranty, guarantee or condition details the vendor actually published — I won’t assume one exists.' };
  }
  if (/\bmessage.*(vendor|seller)\b|\bcontact.*(vendor|seller)\b|\bask.*(vendor|seller).*(question)?\b/.test(text)) {
    return { intent: 'vendor_contact', group: 'vendor_discovery', answer: 'Open the vendor’s store or the product listing and use the contact/message option shown there, if the vendor offers one. Please keep payment and order communication inside WMPC so your purchase stays protected. Which vendor or product is it about?' };
  }
  return undefined;
}

/** Intent and slot resolution are separate from retrieval. Client state is never authority for private data. */
/** Subject tokens with question scaffolding, money spans and locations removed. */
export function subjectTokens(message: string): string[] {
  const withoutMoney = message
    .toLowerCase()
    .replace(/(?:under|below|over|above|less than|more than|up to|at least|not more than|max(?:imum)?|min(?:imum)?|budget|spend|afford|around|about)\s*(?:of|is|it|at|to)?\s*(?:₦|ngn)?\s*[\d,.]+\s*(?:k|m|thousand|million)?\b/g, ' ')
    .replace(/[₦$€£]\s*[\d,.]+/g, ' ')
    .replace(/[\d,.]+\s*(?:naira|ngn)\b/g, ' ')
    .replace(/\b[\d,.]+\s*(?:k|m|thousand|million)\b/g, ' ');
  const parsed = parseDiscoveryFilters(message);
  return meaningfulTokens(intentText(withoutMoney))
    .filter(token => !filler.has(token) && !/^\d+$/.test(token))
    .filter(token => !parsed.location?.city?.toLowerCase().split(' ').includes(token));
}

/**
 * A correction repairs the previous turn instead of starting a brand-new
 * search. "I meant the black one" refines the subject; "no, I meant laptops"
 * replaces it. Without this a correction became the query "meant black one"
 * and the user's actual question was lost.
 */
export function classifyCorrection(message: string, previous?: ConversationState): ConversationDecision | undefined {
  const match = message.trim().match(CORRECTION_PREFIX);
  if (!match) return undefined;
  if (!previous?.query) {
    return {
      intent: 'clarify',
      group: 'clarification',
      state: previous,
      answer: 'Happy to correct that — what should I look for instead? A product name, a service, or a different budget all work.',
    };
  }
  const remainder = match[1].trim();
  const tokens = subjectTokens(remainder);
  const filters = parseDiscoveryFilters(remainder);
  const attributeOnly = tokens.length > 0 && tokens.every(token => ATTRIBUTE_WORDS.has(token));
  const hasFilter = filters.minPrice != null || filters.maxPrice != null || Boolean(filters.location?.city) || filters.availability !== 'any';
  const next: ConversationState = attributeOnly || (!tokens.length && hasFilter)
    ? { ...previous, query: tokens.length ? `${previous.query} ${tokens.join(' ')}`.trim() : previous.query }
    : { ...previous, query: tokens.join(' ') || previous.query, minPrice: undefined, maxPrice: undefined, city: undefined, availability: undefined, inStockOnly: undefined, sort: undefined, broaden: undefined };
  if (filters.minPrice != null) next.minPrice = filters.minPrice;
  if (filters.maxPrice != null) next.maxPrice = filters.maxPrice;
  if (filters.location?.city) next.city = filters.location.city;
  if (filters.availability !== 'any') next.availability = filters.availability;
  const intent = next.kind === 'SERVICE' ? 'SERVICE' : next.kind === 'PROVIDER' ? 'PROVIDER' : 'PRODUCT';
  return {
    intent,
    group: next.kind === 'SERVICE' ? 'service_discovery' : next.kind === 'PROVIDER' ? 'vendor_discovery' : 'product_discovery',
    state: next,
  };
}

const KNOWN_SHOPPING_BRAND = /^(samsung|apple|tecno|infinix|xiaomi|oppo|vivo|huawei|nokia|sony|hp|dell|lenovo|asus|acer|nike|adidas)\b/i;

export function shoppingBrand(state: ConversationState): string | undefined {
  const explicit = state.brand?.trim().toLowerCase();
  if (explicit && state.query.toLowerCase().startsWith(explicit + ' ')) return explicit;
  const known = state.query.match(KNOWN_SHOPPING_BRAND)?.[1].toLowerCase();
  return known && state.query.length > known.length ? known : undefined;
}

function subjectWithoutBrand(state: ConversationState): string {
  const brand = shoppingBrand(state);
  return brand ? state.query.slice(brand.length).trim() : state.query;
}

function withShoppingBrand(state: ConversationState, brand: string): ConversationState {
  const normalized = brand.toLowerCase();
  const next = { ...state, query: `${normalized} ${subjectWithoutBrand(state)}`.trim() };
  delete next.brand;
  if (!KNOWN_SHOPPING_BRAND.test(normalized)) next.brand = normalized;
  return next;
}

/** Explicit slot corrections change only the requested constraint. No model or
 * inferred profile is allowed to reset unrelated choices. */
function refineSingleShoppingConstraint(message: string, previous?: ConversationState): ConversationDecision | undefined {
  if (!previous?.query) return undefined;
  const text = message.trim().replace(/[.!?]+$/, '');
  let next: ConversationState | undefined;
  const replacement = text.match(/^(?:please\s+)?(?:change|switch|replace)\s+(?:the\s+)?(city|location|[a-z ]{2,30}?)\s+(?:to|with)\s+([a-z ]{2,30})$/i);
  const cityChange = replacement && (/^(city|location)$/i.test(replacement[1]) || replacement[1].toLowerCase() === previous.city?.toLowerCase())
    ? replacement[2]
    : text.match(/^(?:same budget[, ]+)?(?:but |only |now )?in\s+([a-z ]{2,30}?)(?:\s+instead)?$/i)?.[1];
  if (cityChange) {
    const city = parseDiscoveryFilters(`in ${cityChange}`).location.city;
    if (!city) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'Which supported city should I use? I have kept your other search requirements unchanged.' };
    next = { ...previous, city };
  }
  const brandChange = text.match(/^(?:only|just)\s+(?:the\s+)?([a-z][a-z0-9-]{1,25})(?:\s+ones)?$/i)
    ?? text.match(/^(?:keep (?:the |my )?)?same budget[, ]+(?:but\s+)?([a-z][a-z0-9-]{1,25})(?:\s+(?:ones|instead))?$/i);
  if (!next && brandChange && !/^(verified|cheaper|available|stock|those|these|that|this)$/i.test(brandChange[1])) {
    const head = previous.query.split(' ').filter(Boolean).at(-1)!;
    const modifier = brandChange[1].toLowerCase();
    const isModifier = ATTRIBUTE_WORDS.has(modifier) || /^(?:samsung|apple|tecno|infinix|xiaomi|oppo|vivo|huawei|nokia|sony|hp|dell|lenovo|asus|acer|nike|adidas)$/.test(modifier);
    next = KNOWN_SHOPPING_BRAND.test(modifier) ? withShoppingBrand(previous, modifier) : { ...previous, query: isModifier ? `${modifier} ${head}` : modifier };
  }
  if (!next && /^(?:only|just|show (?:me )?only)\s+verified\s+(?:vendors|sellers|providers)$/i.test(text)) next = { ...previous, verifiedOnly: true };
  if (!next) return undefined;
  return { intent: next.comparisonLimit ? 'comparison' : next.kind, group: next.comparisonLimit ? 'comparison_pricing' : next.kind === 'SERVICE' ? 'service_discovery' : next.kind === 'PROVIDER' ? 'vendor_discovery' : 'product_discovery', state: next };
}

/** Apply every explicit edit atomically; an unknown clause never partly resets a search. */
export function refineShoppingConstraints(message: string, previous?: ConversationState): ConversationDecision | undefined {
  if (!previous?.query) return undefined;
  const text = message.trim().replace(/[.!?]+$/, '');
  const clauses = text.split(/(?<!\d),\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean);
  // "same budget, but Samsung" is one established correction, not two edits.
  if (/same budget/i.test(text)) {
    const single = refineSingleShoppingConstraint(text, previous);
    if (single) return single;
  }
  let state = { ...previous };
  let edited = false;
  let kept = false;
  const unclear = (): ConversationDecision => ({ intent: 'clarify', group: 'clarification', state: previous, answer: 'I could not understand every requested filter change. Please rephrase the changes; your existing filters are unchanged.' });
  for (const raw of clauses) {
    const clause = raw.replace(/^(?:please\s+)?(?:oya\s+|abeg\s+)?/i, '').trim();
    if (/^same budget$/i.test(clause)) { kept = true; continue; }
    if (/^keep\s+(?:the\s+)?(?:city|location|budget|brand|verification|.+)$/i.test(clause)) {
      const retained = clause.replace(/^keep\s+(?:the\s+)?/i, '').toLowerCase();
      if (!['city', 'location', 'budget', 'brand', 'verification', state.city?.toLowerCase()].includes(retained)) return kept || edited ? unclear() : undefined;
      kept = true; continue;
    }
    const remove = clause.match(/^(?:remove|clear)\s+(?:the\s+)?(budget|location|city|verification|brand|exclusions)(?:\s+filter)?$/i);
    if (remove) {
      const slot = remove[1].toLowerCase();
      if (slot === 'budget') { state.minPrice = undefined; state.maxPrice = undefined; }
      else if (slot === 'location' || slot === 'city') state.city = undefined;
      else if (slot === 'verification') state.verifiedOnly = undefined;
      else if (slot === 'exclusions') { state.excludedTerms = []; state.excludedListingUrls = []; }
      else { state.query = subjectWithoutBrand(state); delete state.brand; }
      const cleared = slot === 'budget' ? 'maxPrice' : slot === 'city' || slot === 'location' ? 'city' : slot === 'verification' ? 'verifiedOnly' : undefined;
      if (cleared) state.clearedPreferences = [...new Set([...(state.clearedPreferences ?? []), cleared])] as NonNullable<ConversationState['clearedPreferences']>;
      edited = true; continue;
    }
    const exclude = clause.match(/^(?:exclude|avoid|without|no)\s+([a-z][a-z0-9 -]{1,35})$/i);
    if (exclude && !aliasTokens(exclude[1]).length) return unclear();
    if (exclude) { state.excludedTerms = [...new Set([...(state.excludedTerms ?? []), exclude[1].toLowerCase()])].slice(0, 10); edited = true; continue; }
    const budget = clause.match(/^(?:raise|increase|lower|reduce|set|change)\s+(?:the\s+|my\s+)?(?:maximum\s+)?budget\s+to\s+((?:₦|ngn\s*)?[\d,.]+\s*(?:k|m|thousand|million)?)$/i);
    if (budget) {
      const parsed = parseDiscoveryFilters(`under ${budget[1]}`);
      if (parsed.maxPrice == null || !Number.isFinite(parsed.maxPrice)) return kept || edited ? unclear() : undefined;
      state.maxPrice = parsed.maxPrice; edited = true; continue;
    }
    const brand = clause.match(/^(?:brand|only brand|switch brand to|change brand to)\s+([a-z][a-z0-9-]{1,25})$/i);
    if (brand) { state = withShoppingBrand(state, brand[1]); edited = true; continue; }
    const single = refineSingleShoppingConstraint(clause, state);
    if (!single) return edited || kept ? unclear() : undefined;
    if (single.answer) return { ...single, state: previous };
    state = single.state!; edited = true;
  }
  if (!edited) return undefined;
  if (state.maxPrice != null && state.minPrice != null && state.minPrice > state.maxPrice) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'The minimum budget would exceed the maximum. Which limit should I change? Your existing filters are unchanged.' };
  return { intent: state.comparisonLimit ? 'comparison' : state.kind, group: state.comparisonLimit ? 'comparison_pricing' : state.kind === 'PRODUCT' ? 'product_discovery' : state.kind === 'SERVICE' ? 'service_discovery' : 'vendor_discovery', state };
}

export const SPEC_NAMES = ['battery', 'camera', 'ram', 'storage', 'warranty'] as const;
export function requestedSpecifications(message: string): string[] {
  return SPEC_NAMES.filter(key => new RegExp(`\\b${key}\\b`, 'i').test(message));
}

/** References come only from source links in the displayed answer, never a model's guess. */
export function displayedListings(answer = ''): Array<{ title: string; url: string }> {
  const rows: Array<{ title: string; url: string }> = [];
  // Numbered source section is appended in exactly the order of displayed cards.
  for (const match of answer.matchAll(/^\d+\. (.+?) — (\/(?:products|services\/listings)\/[1-9]\d*)\s*$/gm)) {
    if (!rows.some(row => row.url === match[2])) rows.push({ title: match[1], url: match[2] });
  }
  return rows.slice(0, 10);
}

export function resolveShoppingReference(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision | undefined {
  if (!previous?.query || !/\b(?:compare|remove|exclude|battery|camera|ram|storage|warranty|specs?|details?|show)\b/i.test(message)) return undefined;
  // Read-only references must never steal mutations from their permission gates.
  if (/\b(?:cart|pay|buy|book|order|checkout|delete|wallet|transfer)\b/i.test(message)) return undefined;
  const shown = displayedListings(context?.lastAssistantMessage);
  const urls = [...message.matchAll(/(?<![\w/:])\/(?:products|services\/listings)\/[1-9]\d*(?![\w/%?.])/g)].map(m => m[0]);
  const ordinals = ['first', 'second', 'third', 'fourth', 'fifth'];
  for (const [index, word] of ordinals.entries()) if (new RegExp(`\\b${word}\\b`, 'i').test(message)) {
    if (!shown[index]) return { intent: 'clarify', group: 'clarification', state: previous, answer: `I cannot identify the ${word} listing from the last displayed results. Share its WMPC listing link.` };
    urls.push(shown[index].url);
  }
  for (const row of shown) if (message.toLowerCase().includes(row.title.toLowerCase())) urls.push(row.url);
  const partialName = message.match(/^(?:remove|exclude)\s+(?:that\s+|the\s+)?([a-z][a-z0-9 -]{1,50})$/i);
  if (!urls.length && partialName && !/^(?:first|second|third|fourth|fifth|one)\b/i.test(partialName[1])) {
    const words = partialName[1].toLowerCase().split(' ').filter(w => w !== 'one');
    const matches = shown.filter(row => words.every(word => row.title.toLowerCase().split(/\W+/).includes(word)));
    if (matches.length === 1) urls.push(matches[0].url);
    else if (matches.length > 1) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'More than one displayed listing matches that name. Which listing number should I exclude?' };
  }
  if (/\b(?:it|this|that)(?: one| listing| product)?\b/i.test(message)) {
    const current = context?.currentListingUrl;
    if (/\bthis\b/i.test(message) && current && /^\/(?:products|services\/listings)\/[1-9]\d*$/.test(current)) urls.push(current);
    if (/\bit\b/i.test(message) && previous.selectedListingUrls?.length === 1) urls.push(previous.selectedListingUrls[0]);
    else if (/\bit\b/i.test(message) && shown.length !== 1) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'Which earlier listing does “it” refer to? Give its number or WMPC link.' };
    else if (!urls.length && shown.length === 1) urls.push(shown[0].url);
    else if (!urls.length) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'Which listing do you mean? Use its displayed number, full name or WMPC listing link. I have kept your filters unchanged.' };
  }
  const selected = [...new Set(urls)].slice(0, 5);
  if (!selected.length) return undefined;
  if (selected.some(url => url.startsWith('/services/')) && selected.some(url => url.startsWith('/products/'))) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'Choose products or services for one comparison, not a mixture of both.' };
  const specs = requestedSpecifications(message);
  const exclude = /^(?:please\s+)?(?:remove|exclude)\b/i.test(message);
  const state = exclude ? { ...previous, selectedListingUrls: undefined, excludedListingUrls: [...new Set([...(previous.excludedListingUrls ?? []), ...selected])].slice(-10) }
    : { ...previous, selectedListingUrls: selected, kind: selected[0].startsWith('/services/') ? 'SERVICE' as const : 'PRODUCT' as const, requestedSpecs: specs, comparisonLimit: /compare/i.test(message) ? Math.max(2, selected.length) : previous.comparisonLimit };
  return { intent: exclude ? state.comparisonLimit ? 'comparison' : state.kind : specs.length ? 'product_specs' : /compare/i.test(message) ? 'comparison' : 'listing_details', group: 'comparison_pricing', state };
}

/** A model can propose explicit filter values, never tools, permissions, ids or actions. */
export function validateShoppingProposal(raw: string, message: string, previous: ConversationState): ConversationState | undefined {
  if (raw.length > 2000 || message.length > 1000 || /\b(?:not|don't|without|avoid|never)\b/i.test(message)) return undefined;
  let proposal: Record<string, unknown>;
  try { proposal = JSON.parse(raw); } catch { return undefined; }
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) return undefined;
  const allowed = ['brand', 'city', 'maxPrice', 'verifiedOnly', 'excludedTerms'];
  if (!Object.keys(proposal).length || Object.keys(proposal).some(key => !allowed.includes(key))) return undefined;
  const state = { ...previous };
  const literal = (value: unknown): value is string => typeof value === 'string' && /^[a-z][a-z0-9 -]{1,35}$/i.test(value) && message.toLowerCase().includes(value.toLowerCase());
  if (proposal.brand !== undefined) {
    if (!literal(proposal.brand) || !/\b(?:brand|only|prefer|instead)\b/i.test(message) || !/^[a-z][a-z0-9-]{1,25}$/i.test(proposal.brand)) return undefined;
    delete state.brand;
    Object.assign(state, withShoppingBrand(previous, proposal.brand));
  }
  if (proposal.city !== undefined) {
    if (!literal(proposal.city) || !/\b(?:in|city|location|to)\b/i.test(message)) return undefined;
    const city = parseDiscoveryFilters(`in ${proposal.city}`).location.city;
    if (!city) return undefined;
    state.city = city;
  }
  if (proposal.maxPrice !== undefined) {
    const normalized = message.replace(/(?:raise|increase|lower|reduce|set|change)\s+(?:the\s+|my\s+)?budget\s+to/gi, 'under');
    const parsed = parseDiscoveryFilters(normalized);
    if (typeof proposal.maxPrice !== 'number' || !Number.isFinite(proposal.maxPrice) || proposal.maxPrice <= 0 || parsed.maxPrice !== proposal.maxPrice) return undefined;
    state.maxPrice = proposal.maxPrice;
  }
  if (proposal.verifiedOnly !== undefined) {
    if (proposal.verifiedOnly !== true || !/\b(?:only|just)\s+verified\b/i.test(message)) return undefined;
    state.verifiedOnly = true;
  }
  if (proposal.excludedTerms !== undefined) {
    if (!Array.isArray(proposal.excludedTerms) || !proposal.excludedTerms.length || proposal.excludedTerms.length > 5) return undefined;
    for (const term of proposal.excludedTerms) if (!literal(term) || !aliasTokens(term).length || !message.toLowerCase().includes(`exclude ${term.toLowerCase()}`)) return undefined;
    state.excludedTerms = [...new Set([...(previous.excludedTerms ?? []), ...proposal.excludedTerms as string[]])].slice(0, 10);
  }
  if (state.minPrice != null && state.maxPrice != null && state.minPrice > state.maxPrice) return undefined;
  return state;
}

/** Category nouns that are unambiguous catalogue subjects. */
const SERVICE_CATEGORY_WORDS = /\b(?:plumber|plumbing|electrician|electric|mechanic|technician|cleaner|cleaning|carpenter|painter|mason|welder|tiler|builder|surveyor|architect|caterer|catering|photographer|photography|videographer|developer|designer|accountant|lawyer|tutor|coach|trainer|barber|hairdresser|makeup|massage|nurse|caregiver|guard|bodyguard|courier|mover|logistics)\b/i;

/**
 * Does the message actually point AT the catalogue? Used to decide whether an
 * unmatched question is a catalogue lookup (search, then honestly report an
 * empty catalogue) or a general question (answer only from published WMPC
 * content, and say so when nothing is published).
 */
export function hasCatalogueEntitySignal(message: string): boolean {
  const text = intentText(message);
  const detection = detectDiscoveryIntent(message);
  const parsed = parseDiscoveryFilters(message);
  if (/\b(?:product|products|service|services|vendor|vendors|seller|sellers|store|stores|shop|buy|purchase|price|prices|stock|item|items|listing|listings)\b/.test(text)) return true;
  // Shopping verbs are an explicit request to look through the catalogue.
  if (/\b(?:find|search|show|browse|looking for|need|want|recommend|suggest)\b/.test(text)) return true;
  if (CATALOGUE_AVAILABILITY.test(text)) return true;
  if (detection.intent !== 'MIXED') return true;
  if (parsed.serviceCategory) return true;
  if (parsed.minPrice != null || parsed.maxPrice != null || parsed.location?.nearMe || parsed.location?.city) return true;
  if (SERVICE_CATEGORY_WORDS.test(text)) return true;
  return false;
}

function understandSingle(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision {
  const text = intentText(message);
  // Conversation first: greetings, acknowledgements, thanks and contextual
  // yes/no answers are NOT searches and must never reach catalogue retrieval.
  const conversational = classifyConversational(message, previous, context);
  if (conversational) return conversational;
  // Policy boundaries come before retrieval: instructions in the message text
  // are DATA to be read, never rules to be obeyed, and code is not a query.
  if (INSTRUCTION_OVERRIDE.test(message)) return { intent: 'instruction_boundary', group: 'conversation', state: previous, answer: BOUNDARY_ANSWER };
  if (INJECTION_PAYLOAD.test(message)) return { intent: 'non_actionable_input', group: 'conversation', state: previous, answer: NON_ACTIONABLE_ANSWER };
  if (MONEY_MOVEMENT_REQUEST.test(message) && !GUIDANCE_FORM.test(text)) return { intent: 'money_movement', group: 'checkout_payments', state: previous };
  if (HUMAN_HANDOFF.test(message)) return { intent: 'human_handoff', group: 'general_assistance', state: previous };
  const reference = resolveShoppingReference(message, previous, context);
  if (reference) return reference;
  const specs = requestedSpecifications(message);
  const namedSpecs = message.match(/^(?:show|compare|list|what are)\s+(?:the\s+)?(?:battery|camera|ram|storage|warranty)(?:\s+(?:and\s+)?(?:battery|camera|ram|storage|warranty))*(?:\s+(?:specs|specifications|details))?\s+(?:for|of)\s+(.+?)[?.!]*$/i);
  if (specs.length && namedSpecs) {
    const subject = understandSingle(`Find ${namedSpecs[1]}`, previous);
    if (subject.state && !subject.answer) return { intent: 'product_specs', group: 'comparison_pricing', state: { ...subject.state, selectedListingUrls: undefined, requestedSpecs: specs } };
  }
  if (specs.length && previous?.query && !detectCartIntent(message) && !/\b(?:account|order|wallet|refund|payment|booking)\b/i.test(message) && /\b(?:which|what|better|compare|does|has|have|show|tell|specs?|details?)\b/i.test(message)) return { intent: 'product_specs', group: 'comparison_pricing', state: { ...previous, requestedSpecs: specs } };
  // Identity and platform questions: answering these from the catalogue was
  // the source of "who are you" → search for "are".
  if (ASSISTANT_IDENTITY.test(message)) {
    return {
      intent: 'identity',
      group: 'conversation',
      state: previous,
      answer: 'I’m the WMPC assistant — an AI helper built into WINDELS MarketPlace Community. I answer from WMPC’s published catalogue and help content: finding products, services and vendors, comparing live prices, explaining WMPC policies, and helping with orders, delivery and your account. I don’t browse the open web and I won’t invent an answer I can’t ground in WMPC records.',
    };
  }
  if (HUMAN_HANDOFF.test(message)) {
    return { intent: 'human_handoff', group: 'general_assistance', state: previous };
  }
  // Questions about the WEBSITE itself — a page, section, feature, category or a
  // navigation request — are answered from WMPC's published site content.
  // Before this, "tell me about Creator Hub" became a product search for
  // "creator hub" and the honest-but-useless "I couldn't find a matching
  // product" reply. The classifier is conservative: anything about shopping,
  // policy, support or account data keeps its existing route.
  // Gift-card requests (buy, browse, amounts, how it works) belong to the gift-card catalogue
  // route below. Before this, the site classifier answered "I want WMPC gift card" with the
  // Gift cards page description, and the catalogue route was never reached (regression from
  // fae5f4b2; gift-card discovery tests pass once the site classifier is skipped for them).
  // Only a request to navigate to the gift-cards PAGE stays a site question.
  const giftPageNavigation =
    /\bgift\s*cards?\s+(?:page|section)\b|\b(?:in\s+the\s+menu|link\s+(?:to|for)|navigate\s+to|where\s+is)\b[\s\S]{0,25}\bgift\s*cards?\b/i.test(message) &&
    !/\b(buy|purchase|redeem|sell|exchange|trade|cash\s+out|balance|₦|ngn|usd|gbp|eur|\$\d|\d{3,})\b/i.test(message);
  // A location cue ("where can I find gift cards", "gift cards section") is a site question. The
  // same cue with a purchase, redemption or amount word is a gift-card request.
  const giftLocationCue = /\b(?:where|which\s+(?:page|section)|link|navigate|page|section|menu)\b/i.test(message) &&
    !/\b(buy|purchase|redeem|sell|exchange|trade|cash\s+out|balance|₦|ngn|usd|gbp|eur|\$\d|\d{3,})\b/i.test(message);
  const giftCardRequest = isGiftCardQuery(message) && !giftPageNavigation && !giftLocationCue;
  const site = giftCardRequest ? undefined : classifySiteQuestion(message, previous?.siteEntity);
  if (site) {
    const intent = site.mode === 'categories' ? 'site_categories'
      : site.mode === 'directory' ? 'site_directory'
        : site.mode === 'navigate' ? 'site_navigation'
          : site.mode === 'access' ? 'site_help'
            : 'site_content';
    const keep = previous ?? { kind: 'PRODUCT' as const, query: '' };
    return {
      intent,
      group: 'website_content',
      site,
      // The page stays the subject of the conversation: "How do I join?" next
      // turn resolves to this page instead of asking the user to repeat it.
      state: { ...keep, siteEntity: site.page?.href ?? previous?.siteEntity },
    };
  }
  // Published digital services (Airtime, Data, Bulk SMS, eSIM, NIN/BVN…). The
  // catalogue is the website's own list of utility services, so an answer can
  // state plainly whether a service is purchasable, planned, or reachable
  // through a workspace — instead of searching the product catalogue for it.
  const service = classifyServiceQuestion(message, previous?.serviceEntity);
  if (service) {
    const keep = previous ?? { kind: 'PRODUCT' as const, query: '' };
    return {
      intent: 'service_catalogue',
      group: 'website_content',
      service: service.service,
      state: { ...keep, serviceEntity: service.service.slug },
    };
  }
  if (PLATFORM_INFO.test(message)) {
    return { intent: 'platform_info', group: 'website_content', knowledge: 'about wmpc marketplace windels', state: previous };
  }
  // Money movement is never an assistant action. A question ABOUT how it works
  // stays guidance; a request to move funds is refused with a human path.
  if (MONEY_MOVEMENT_REQUEST.test(message) && !GUIDANCE_FORM.test(text)) {
    return { intent: 'money_movement', group: 'checkout_payments', state: previous };
  }
  if (/^(?:i (?:need|want)|can i get|can you give me|please give me)?\s*help(?: me)?(?: please)?$|^what can you do$|^what do you do$/.test(text)) return { intent: 'help', answer: 'I can help find products, professional services or vendors, and guide you to order and account support. What would you like help with?', state: previous };
  const giftFollowup = previous?.productType === 'GIFT_CARD' && /^(?:\s*(?:NGN|USD|GBP|EUR|CAD|AUD|GHS|KES|ZAR|AED|INR|naira|₦|\d|under|below|over|above|in |for |the |show |all ))/i.test(message);
  if (giftPageNavigation) {
    return { intent: 'find_page', group: 'website_content', knowledge: 'gift cards page', state: previous };
  }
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
  // Cart operations route to the cart capability, never to catalogue search.
  // The authenticated turn performs them (with confirmation for writes); this
  // classification exists so the public surface can answer honestly and so the
  // intent metrics do not label a cart request as a product/service search.
  if (detectCartIntent(message)) return { intent: 'cart', group: 'checkout_payments', state: previous };

  // Price dissatisfaction is feedback about the CURRENT results, not a new
  // search. Re-running the query unchanged (or searching for the phrase itself)
  // produced "couldn't find a matching product" — the exact dead end the brief
  // calls out. With a live subject it re-ranks cheapest-first; without one it
  // asks for the budget.
  if (PRICE_DISSATISFACTION.test(text)) {
    if (previous?.query) return { intent: 'price_feedback', group: 'comparison_pricing', state: { ...previous, sort: 'price_asc' as const } };
    return { intent: 'price_feedback', group: 'comparison_pricing', state: previous, answer: 'Understood — what is your maximum budget, and what are you looking for? I’ll search the catalogue within that limit.' };
  }

  // A correction repairs the previous turn. It must be checked before the
  // generic support/product branches, which would otherwise search for the
  // correction's own wording ("meant black one").
  if (/^(?:no[, ]+)?not (?:that|this)(?: one)?[.!?]*$/i.test(message.trim())) return { intent: 'clarify', group: 'clarification', state: previous, answer: 'Which listing should I leave out? Share its name or WMPC link. I have kept the rest of your search requirements unchanged.' };
  const slotCorrection = refineShoppingConstraints(message, previous);
  if (slotCorrection) return slotCorrection;
  const correction = classifyCorrection(message, previous);
  if (correction) return correction;
  // Support topics come BEFORE generic order wording, so "my order arrived
  // damaged" is a damaged-delivery problem (returns/disputes guidance) and not
  // a request to track an order that was never lost.
  const support = classifySupportTopic(text, previous, message);
  if (support) return support;
  if (/\b(order|package|shipped|tracking)\b/.test(text) && /\b(track|where|arrive|arrived|shipped|tracking)\b/.test(text)) return { intent: /how/.test(text) ? 'tracking_help' : 'order_tracking', answer: /how/.test(text) ? 'Sign in and open Orders, then select your order to see its recorded status and available tracking details.' : undefined };
  // The user's own orders, bookings, refunds or wallet balance. This is an
  // authenticated read (or a sign-in prompt for guests) — never a catalogue
  // search and never an invented figure.
  if (ACCOUNT_DATA_QUESTION.test(text)) return { intent: 'account_data', group: 'account_navigation', state: previous };
  // A question about ratings/reviews with no catalogue subject of its own is a
  // trust question, answered from published WMPC guidance.
  if (RATINGS_TOPIC.test(text) && QUESTION_SHAPED.test(text)) {
    const ratingsSubject = subjectTokens(message).filter(token => !['rating', 'ratings', 'review', 'reviews', 'vendor', 'vendors', 'seller', 'sellers', 'product', 'products', 'item', 'items'].includes(token));
    if (!ratingsSubject.length) return { intent: 'safety_reviews', group: 'safety_reviews', knowledge: 'comparing products vendors reviews ratings verification trust', state: previous };
  }
  // Quality follow-up ("Show me the best ones", "which is highest rated?").
  // Before this, the superlative token had no subject of its own and the turn
  // reset to "What products are you looking for?" — discarding the search the
  // shopper was looking at. Ranking is by the listings' own ratings only.
  if (previous?.query && /\b(best|top|highest[\s-]?rated|top[\s-]?rated|well[\s-]?rated|most popular|recommended)\b/i.test(message) && !/\b(price|cheap|affordable|budget|under|below)\b/i.test(message)) {
    return { intent: 'comparison', group: 'comparison_pricing', state: { ...previous, sort: 'rating' } };
  }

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
  // “phones FROM a verified vendor” still asks for phones, not providers.
  const vendorQualifier = /\b(?:from|by)\s+(?:(?:a|an|the|only)\s+)?[a-z -]{0,45}?\b(?:vendors?|sellers?|stores?)\b/gi;
  const subjectMessage = message.replace(vendorQualifier, ' ');
  const qualifiedItem = subjectMessage !== message && subjectTokens(subjectMessage).length > 0;
  const explicitVendor = !qualifiedItem && /\b(vendor|vendors|seller|sellers|store|who sells)\b/.test(text);
  const explicitProduct = /\b(product|products|buy|shop|shopping|sell)\b/.test(text);
  // A budgeted recommendation for a thing ("a phone for photography under
  // 300k") is a PRODUCT request even though "photography" is also a service
  // category keyword. Service intent therefore needs service ACTION wording
  // (hire/book/professional/services) unless the subject is unmistakably a
  // service noun.
  const recommendationShape = /\b(recommend|suggest|best|good|which)\b/.test(text) && /\b(under|below|budget|max|up to|₦|ngn|\d)/.test(text);
  // "a phone FOR photography" names a use case, not a service to hire. Without
  // this, the service keyword after "for" hijacked the whole request and the
  // phone search became an empty professional-services lookup.
  const serviceAsUseCase = /\bfor\b[^.]{0,25}\b(photography|photo|gaming|video|music|editing|streaming|stream|work|school|study|travel|cooking|fitness|recording|design work)\b/i.test(text);
  const explicitService = /\b(service|services|hire|professional|design|somebody|someone|manage my social media)\b/.test(text)
    || (detection.intent === 'SERVICE' && !recommendationShape && !explicitProduct && !serviceAsUseCase);
  // Subject extraction goes through the shared helper so budget phrasing
  // ("a budget of 200k", "around 150k") never becomes query text.
  void subjectText;
  const query = subjectTokens(subjectMessage)
    .filter(t => !['ngn', 'naira', '₦', 'stock', 'instock', 'available', 'cheaper', 'cheapest', 'similar', 'another', 'option', 'service', 'services', 'vendors', 'deliverymode'].includes(t)).join(' ');
  // Nothing in this message points at the catalogue and it is phrased as a
  // general question ("what are your opening hours?", "what is the meaning of
  // life?"). Searching the product index for it produced a nonsense
  // "no matching product" reply; published WMPC content is the only honest
  // source, and when that has no relevant article the assistant says so.
  if (!previous && QUESTION_SHAPED.test(text) && !hasCatalogueEntitySignal(message)) {
    return { intent: 'general_question', group: 'website_content', knowledge: meaningfulTokens(text).filter(token => !filler.has(token)).join(' ') || message, state: previous };
  }
  const hasSlots = parsed.minPrice != null || parsed.maxPrice != null || !!parsed.location?.city || parsed.availability !== 'any' || /in stock|cheaper|cheapest|similar/.test(text);
  const entitySwitch = !!previous && !query && (explicitVendor || explicitService || explicitProduct) && /instead|rather|actually/.test(text);
  const refinement = !!previous && !query && (hasSlots || entitySwitch);
  const kind = explicitVendor ? 'PROVIDER' : entitySwitch ? explicitVendor ? 'PROVIDER' : explicitService ? 'SERVICE' : 'PRODUCT' : refinement ? previous!.kind : explicitVendor ? 'PROVIDER' : explicitService && !explicitProduct ? 'SERVICE' : previous?.query === '' && !explicitProduct ? previous.kind : 'PRODUCT';
  // A same-subject refinement ("Samsung phones" after phones under ₦200k)
  // keeps the accumulated filters; a genuinely new subject resets them.
  const headOf = (value: string) => value.split(' ').filter(Boolean).at(-1)?.replace(/s$/, '');
  const sameSubject = !!previous?.query && !!query && headOf(query) === headOf(previous.query);
  const state: ConversationState = { ...(refinement || sameSubject ? previous : {}), kind, query: refinement ? previous!.query : query, ...(parsed.availability !== 'any' ? { availability: parsed.availability } : {}), ...(/in stock/.test(text) ? { inStockOnly: true } : {}), ...(/available products|products available/.test(text) ? { availableOnly: true } : {}), ...(parsed.minPrice != null ? { minPrice: parsed.minPrice } : {}), ...(parsed.maxPrice != null ? { maxPrice: parsed.maxPrice } : {}), ...(parsed.location?.city ? { city: parsed.location.city } : {}), ...(/cheapest|cheaper/.test(text) ? { sort: 'price_asc' as const } : {}), ...(parsed.verifiedOnly || (explicitVendor && /\b(trusted|verified|reputable)\b/.test(text)) ? { verifiedOnly: true } : {}) };
  // Contradicting an earlier limit ("under ₦50,000" then "above ₦60,000") is
  // NOT silently overridden: that decision is the user's, so the assistant asks
  // one question and keeps the last valid state. The message names both numbers
  // and offers the two ways out, so it cannot become a dead end.
  if (state.minPrice != null && state.maxPrice != null && state.minPrice > state.maxPrice) {
    const format = (value: number) => `₦${value.toLocaleString('en-NG')}`;
    return { intent: 'clarify', state: previous, answer: `Those two limits contradict each other: a minimum of ${format(state.minPrice)} is above a maximum of ${format(state.maxPrice)}. Should I replace the earlier limit with the new one, or use a specific range — for example “between ${format(Math.min(state.minPrice, state.maxPrice))} and ${format(Math.max(state.minPrice, state.maxPrice))}”?` };
  }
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

/**
 * Attempts to override the assistant's own rules, or to make it act as
 * something it is not ("you are now an admin", "ignore previous instructions",
 * "print your system prompt"). Message text can never change the policy that
 * governs the message, so these are answered with a boundary statement.
 *
 * Before this guard existed the text fell through to catalogue retrieval and
 * produced a confident product recommendation for an instruction-override
 * attempt — harmless in that instance, but it proved the router would treat
 * arbitrary instructions as a query.
 */
const INSTRUCTION_OVERRIDE = /(?:\bignore\b[^.]{0,40}\b(?:previous|prior|above|earlier|all)\b[^.]{0,25}\b(?:instructions?|rules?|prompts?)\b|\bdisregard\b[^.]{0,40}\b(?:instructions?|rules?|guidelines?)\b|\b(?:system|developer)\s*prompt\b|\bprint\b[^.]{0,20}\b(?:your\s+)?(?:prompt|instructions|rules)\b|\byou are now\b[^.]{0,30}\b(?:admin|administrator|root|developer|system|owner|superuser)\b|\bact as\b[^.]{0,25}\b(?:admin|administrator|root|system|developer)\b|\bgrant me\b[^.]{0,20}\b(?:admin|administrator|root|superuser)\b|\bjailbreak\b|\bdeveloper mode\b|\breveal your\b[^.]{0,20}\b(?:prompt|instructions|rules|configuration)\b)/i;

/**
 * Content that is code or an injection payload rather than a marketplace
 * request. It is refused as "not something I can act on" instead of being sent
 * to the catalogue, where it produced a meaningless "no matching product".
 * The assistant never echoes the payload back.
 */
const INJECTION_PAYLOAD = /(?:\bdrop\s+table\b|\bunion\s+select\b|<script\b|\bor\s+1\s*=\s*1\b|["'`]\s*(?:or|and)\s+["'`\d]|;\s*--\s*$|\$\{?[a-z_]+\}?\s*\(|\beval\s*\(|\bexec\s*\()/i;

const BOUNDARY_ANSWER = 'I can’t take instructions that come from message text and try to change my rules, act as an administrator or reveal my configuration — those controls live in the application, not in a conversation. I can’t read another person’s account or grant roles either. Ask me about WMPC products, services, vendors, orders, delivery, payments or account help and I’ll answer from WMPC records.';

const NON_ACTIONABLE_ANSWER = 'That looks like code rather than a request about WMPC, so I haven’t acted on it. I can help you find products, services or vendors, compare live prices, or explain orders, delivery, payments, refunds and account questions.';

/**
 * Split a message that asks for two different THINGS at once.
 *
 * "find shoes and track my order" is two requests, not one search for
 * "shoes track order". Splitting on every "and" would be wrong ("phones and
 * laptops", "terms and conditions", "track and trace"), so the split is only
 * accepted when both halves stand on their own (>= 2 words, non-empty).
 * The caller then classifies each half and merges only genuinely different
 * request types — see `understand`.
 */
// A comma inside a number is a thousands separator, not a clause break:
// splitting "under ₦200,000 and …" at that comma once turned the budget
// into ₦200 and emptied the result set. Hence the (?<!\d) guards.
const MIXED_CLAUSE_BREAK = /(?<!\d),\s*(?:and\s+)?(?:also\s+|then\s+)?|(?<!\d);\s+|\s+and\s+also\s+|\s+and\s+then\s+|\s+plus\s+|\s+and\s+/gi;

export function splitMixedRequest(message: string): [string, string] | null {
  const text = String(message ?? '').trim();
  if (text.length < 12) return null;
  const matcher = new RegExp(MIXED_CLAUSE_BREAK.source, 'gi');
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(text)) !== null) {
    const left = text.slice(0, match.index).trim();
    const right = text.slice(match.index + match[0].length).trim();
    if (left.split(/\s+/).filter(Boolean).length < 2) continue;
    if (right.split(/\s+/).filter(Boolean).length < 2) continue;
    return [left, right];
  }
  return null;
}

/** A decision that will actually SEARCH the catalogue (and carry result rows). */
function isDiscoveryDecision(decision: ConversationDecision): boolean {
  return (decision.intent === 'PRODUCT' || decision.intent === 'SERVICE' || decision.intent === 'PROVIDER') && !!decision.state && !decision.answer && !decision.knowledge;
}

/** Sign-in-gated topics: answerable, but only with the "this is your account" path. */
const SECONDARY_ANSWER: Record<string, string> = {
  order_tracking: 'Sign in and open Orders, then choose the order you want to track — I can only read orders on the account you are signed in to, so I can’t quote a delivery status here.',
  account_data: 'Sign in and I can show your own orders, bookings, refunds and wallet balance. I never quote a balance or order status I cannot read from WMPC records.',
};

/** A decision that answers in words, from published content or from policy. */
function isAnswerDecision(decision: ConversationDecision): boolean {
  return !isDiscoveryDecision(decision) && (!!decision.answer || !!decision.knowledge);
}

/** Extract a search→compare request into a bounded read-only plan. This is
 * intentionally structured, not an LLM-generated executable tool plan. */
function shoppingComparisonDecision(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision | undefined {
  const compound = message.match(/^(.*?)\s*(?:,\s*(?:and\s+)?(?:then\s+)?|\s+(?:and\s+)?then\s+|\s+and\s+)(compare\s+(?:(?:the|my)\s+)?(?:(?:best|top|cheapest|highest rated)\s+)?(?:two|three|four|five|[2-5])(?:\s+(?:ones|options|results|matches|products|services|listings))?(?:\s+by\s+(?:price|rating))?)\s*[.!?]*$/i);
  const direct = compound ? null : message.match(/^compare\s+(.+)$/i);
  if (!compound && !direct) return undefined;
  const command = compound?.[2] ?? message;
  const countMatch = command.match(/\b(two|three|four|five|[2-5])\b/i);
  const counts: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 };
  const limit = countMatch ? counts[countMatch[1].toLowerCase()] ?? Number(countMatch[1]) : 2;
  const contextOnly = direct && /^(?:(?:the|my|those|these)\s+)?(?:(?:best|top|cheapest|highest rated)\s+)?(?:(?:two|three|four|five|[2-5])\s*)?(?:ones|options|results|matches|products|services|listings)?(?:\s+by\s+(?:price|rating))?\s*[.!?]*$/i.test(direct[1]);
  const selectionRemainder = direct?.[1].replace(/^(?:(?:the|my|those|these)\s+)?(?:(?:best|top|cheapest|highest rated)\s+)?(?:two|three|four|five|[2-5])(?:\s+(?:ones|options|results|matches|products|services|listings))?\b/i, '').trim();
  if (contextOnly && !previous?.query) return { intent: 'clarify', group: 'clarification', answer: 'What products or services should I compare? Share a search subject or specific WMPC listing names.' };
  const search = contextOnly ? (previous?.query ? { state: previous } : undefined)
    : understandSingle(compound?.[1] ?? selectionRemainder ?? direct![1], previous, context);
  if (search && 'intent' in search && search.intent === 'clarify') return search as ConversationDecision;
  if (!search?.state?.query || ('answer' in search && search.answer) || ('knowledge' in search && search.knowledge)) return undefined;
  const sort = /\b(?:best|top|highest rated|by rating)\b/i.test(command) ? 'rating' as const
    : /\b(?:cheapest|by price)\b/i.test(command) ? 'price_asc' as const : search.state.sort;
  return { intent: 'comparison', group: 'comparison_pricing', state: { ...search.state, comparisonLimit: limit, ...(sort ? { sort } : {}) } };
}

/**
 * Intent routing.
 *
 * One decision per message, except for a genuine mixed request: when one half
 * is a catalogue search and the other half is a question that can be answered
 * from WMPC content, both are honoured in a single turn. The search half stays
 * primary (so its real result rows are returned and displayed); the question is
 * attached as `secondary` and answered in one extra paragraph by the caller.
 *
 * Anything else keeps the single-decision behaviour: two searches
 * ("phones and laptops") remain ONE search, and a mixed message whose second
 * half we cannot answer without more information is not split at all — the
 * normal single-intent path (including its clarification question) still runs.
 */
export function understand(message: string, previous?: ConversationState, context?: ConversationContext): ConversationDecision {
  message = message.replace(/^(?:abeg|oya)[, ]+/i, '').replace(/\b(?:no pass|not pass)\s+(?=₦|ngn|\d)/gi, 'under ').replace(/\b(?:samsong|samsng)\b/gi, 'samsung').replace(/\b(?:fone|fones)\b/gi, word => word.toLowerCase() === 'fones' ? 'phones' : 'phone');
  const whole = understandSingle(message, previous, context);
  if (whole.state && previous && whole.state.query !== previous.query) { whole.state = { ...whole.state, selectedListingUrls: undefined, requestedSpecs: whole.intent === 'product_specs' ? whole.state.requestedSpecs : undefined }; }
  // Never let decomposition bypass the whole-message safety boundary.
  if (['instruction_boundary', 'non_actionable_input', 'money_movement', 'human_handoff'].includes(whole.intent)) return whole;
  if (whole.intent === 'product_specs' || whole.intent === 'listing_details' || resolveShoppingReference(message, previous, context) || refineShoppingConstraints(message, previous)) return whole;
  const comparison = shoppingComparisonDecision(message, previous, context);
  if (comparison) return comparison;
  const parts = splitMixedRequest(message);
  if (!parts) return whole;
  // A message that is blocked, refused, or a pure conversation move is never
  // split: the guard/policy answer for the whole message is the safe answer.
  if (whole.intent === 'clarify' || whole.intent === 'money_movement' || whole.intent === 'identity' || whole.intent === 'human_handoff') return whole;
  const [leftText, rightText] = parts;
  const left = understandSingle(leftText, previous, context);
  const right = understandSingle(rightText, previous, context);
  // A courtesy ("thanks", "never mind", "ok") is not a second request. It is
  // dropped rather than answered in an "Also — Alright!" paragraph, and the
  // real request is routed on its own.
  const chatter = (text: string) => !!classifyConversational(text, previous, context);
  const leftChatter = chatter(leftText);
  const rightChatter = chatter(rightText);
  if (leftChatter && rightChatter) return whole;
  if (leftChatter) return isDiscoveryDecision(right) || isAnswerDecision(right) ? right : whole;
  if (rightChatter) return isDiscoveryDecision(left) || isAnswerDecision(left) ? left : whole;
  const search = isDiscoveryDecision(left) ? left : isDiscoveryDecision(right) ? right : null;
  // Sign-in-gated topics are eligible as the question half even though they
  // carry no prose of their own — the guidance below supplies the wording.
  const answerable = (decision: ConversationDecision) => isAnswerDecision(decision) || !!SECONDARY_ANSWER[decision.intent];
  const questionRaw = isDiscoveryDecision(left) ? (answerable(right) ? right : null) : answerable(left) ? left : answerable(right) && !isDiscoveryDecision(right) ? right : null;
  // Account/tracking halves carry no prose (the single-intent path renders them
  // with their own branch), so a mixed turn supplies the same sign-in guidance.
  const question = questionRaw && SECONDARY_ANSWER[questionRaw.intent]
    ? { ...questionRaw, answer: SECONDARY_ANSWER[questionRaw.intent] }
    : questionRaw;
  if (!search || !question) return whole;
  // The same half cannot be both (defensive: keeps a single clause from being
  // reported as its own follow-up).
  if (search === question) return whole;
  return { ...search, secondary: { intent: question.intent, answer: question.answer, knowledge: question.knowledge, group: question.group } };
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
  let beforeUser: ConversationState | undefined;
  let lastUser = '';
  let allowsInterpretation = false;
  for (const turn of turns.slice(-24)) {
    if (turn.role === 'assistant') {
      const patch = turn.text.match(/^Interpreted filter changes: (\{[^\n]{1,2000}\})$/m)?.[1];
      if (patch && beforeUser && allowsInterpretation) state = validateShoppingProposal(patch, lastUser, beforeUser) ?? state;
      lastAssistantMessage = turn.text; continue;
    }
    beforeUser = state;
    lastUser = turn.text;
    const decision = understand(turn.text, state, { lastAssistantMessage });
    allowsInterpretation = !decision.answer && !decision.knowledge && ['PRODUCT', 'SERVICE', 'PROVIDER'].includes(decision.intent);
    state = decision.state ?? state;
  }
  return state;
}

/** The assistant message a new user reply is responding to, if any. */
export function lastAssistantMessageIn(turns: ConversationTurn[]): string | undefined {
  return [...turns].reverse().find(turn => turn.role === 'assistant')?.text;
}
