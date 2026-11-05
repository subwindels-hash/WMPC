import { describe, expect, it } from 'vitest';
import { understand } from '../src/services/assistantConversation.js';

/**
 * Regression: the site classifier (fae5f4b2) answered gift-card purchase and browse
 * requests with the Gift cards page description, so the gift-card catalogue route was
 * never reached. Gift-card requests must reach the catalogue route. Location questions
 * about the gift-cards page must stay site questions.
 */
describe('gift-card requests route to the catalogue, page questions stay on the site', () => {
  it.each([
    ['I want WMPC gift card.', 'gift_card_buy'],
    ['Show me all WMPC gift cards.', 'gift_card_buy'],
    ['How do WMPC gift cards work?', 'gift_card_help'],
    ['where can I redeem my gift card', 'gift_card_redeem'],
  ])('%s → %s', (message, intent) => {
    expect(understand(message).intent).toBe(intent);
  });

  it.each([
    'Where can I find Gift Cards?',
    'Where is the gift cards page',
  ])('%s stays a website question', (message) => {
    const decision = understand(message);
    expect(decision.group).toBe('website_content');
    expect(decision.intent).not.toBe('gift_card_buy');
  });
});
