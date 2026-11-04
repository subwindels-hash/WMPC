// ============================================================
// WMPC — sample Blog / Journal content
//
// This file seeds the Articles section on a freshly installed instance so the
// Blog is not an empty shell. Rules it follows deliberately:
//
//   * Nothing is invented news. Every article describes behaviour that exists
//     in this repository (order statuses, escrow, auctions, gift cards, vendor
//     onboarding) or editorial policy that WMPC itself owns.
//   * No invented authors. Articles are attributed to the seeded super-admin
//     account, which is a real account an operator can edit.
//   * No back-dated publication claims. `publishedOffsetDays` is relative to
//     the moment the seed runs, so dates are true to when the content was
//     actually created.
//   * Every article carries the `sample-content` tag. The public UI recognises
//     that tag and shows a "sample article" note, so a reader is never told
//     this is a real newsroom story.
//
// Replace, edit or unpublish these from Dashboard → Blog. Deleting this file
// does not break the blog: the CMS is the source of truth once seeded.
// ============================================================

import { additionalBlogArticles } from './blog-additional-sample-content.mjs';
import { SAMPLE_COVERS } from './blog-cover-images.mjs';

export const SAMPLE_TAG = 'sample-content';

export const BLOG_CATEGORIES = [
  'Buying Guides',
  'Vendor Stories',
  'Marketplace News',
  'Tips & Advice',
];

export const BLOG_ARTICLES = [
  {
    slug: 'welcome-to-wmpc',
    title: 'Welcome to WMPC: your guide to the marketplace',
    categorySlug: 'marketplace-news',
    excerpt: 'Discover how to explore the marketplace, shop thoughtfully and begin building your store on WMPC.',
    tags: ['getting started', 'marketplace', SAMPLE_TAG],
    cover: '/images/blog/journal-policy.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 0,
    body: `# Welcome to WMPC

WINDELS Marketplace Community brings shoppers and sellers together in one place. Whether you are looking for a product or preparing to open a store, this guide is a starting point for exploring the marketplace.

## Explore the marketplace

Browse categories or use search to find products that interest you. Open a listing to review its description, available options, price and delivery information. Take a moment to learn about the seller and check the details before you order.

Our [buyer checklist](/blog/shopping-safely-on-wmpc-buyer-checklist) offers practical questions to ask before checkout.

## Place an order thoughtfully

Create an account when you are ready to shop, choose the options you want and review your cart before paying. Available payment and delivery options may depend on your location and the listing. Keep your order details and follow updates in your account.

For more about payment records and possible refunds, see [wallet, escrow and refunds](/blog/wallet-escrow-and-refunds-explained). Review the applicable terms for your order and contact [Help](/help) if you need assistance.

## Ready to sell?

A useful storefront starts with clear product information, realistic delivery expectations and accurate stock. Our [seller guide](/blog/opening-your-store-on-wmpc-seller-guide) walks through preparing your store and listings. You can also explore the [selling page](/sell) to learn more.

## More to discover

The WMPC Journal brings together buying guides, seller advice and marketplace explainers. Explore our introductions to [auctions](/blog/bidding-in-wmpc-auctions) and [gift cards](/blog/gift-cards-on-wmpc), or read [what the Journal publishes](/blog/what-the-wmpc-journal-publishes).

Start at the [blog](/blog) whenever you need a guide, and check the marketplace itself for the latest available products and services.`,
  },
  {
    slug: 'shopping-safely-on-wmpc-buyer-checklist',
    title: 'How to shop safely on WMPC: a buyer checklist',
    categorySlug: 'buying-guides',
    excerpt:
      'A practical checklist for choosing a vendor, understanding order statuses and using WMPC buyer protection before you check out.',
    tags: ['buyer protection', 'shopping', 'checkout', SAMPLE_TAG],
    cover: '/images/blog/buyer-checklist.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 21,
    body: `# How to shop safely on WMPC

Buying online is only comfortable when you know what happens after you tap **Place order**. This checklist walks through the checks that matter on WMPC, in the order they happen.

![A buyer review](/images/blog/buyer-checklist.png)

## 1. Check the store before the product

A product page tells you what is for sale; the store page tells you who is selling it. Before you order, look at:

- **Verification.** Verified vendor profiles carry a verification mark. It means the business details were reviewed by WMPC — it is not a guarantee of a perfect order, but it is a starting point.
- **Trading history.** Reviews and ratings come from customers who actually completed an order through the platform.
- **Policies.** Stores publish delivery and returns policies. If a delivery timeline looks unrealistic for your location, ask the vendor before paying.

## 2. Understand what you are buying

Read the full description, the variant selector and the stock line. If a listing has options such as sizes or colours, confirm the exact combination before adding to cart — variant choices are committed to the order.

If a product is sold by more than one vendor, compare the store's policy rather than only the price. A lower price with a vague returns policy is usually more expensive in the end.

## 3. Use the cart — not a private transfer

All WMPC orders are created inside the platform so that payment, delivery and dispute records exist in one place. **Pay through WMPC checkout.** A vendor who asks you to send money outside the platform removes exactly the protection you are relying on.

Checkout supports the payment methods enabled for your country, including wallet balance where available. Every payment produces a receipt in your orders area.

## 4. Know the statuses

Your order moves through a defined sequence:

- **PENDING** — created, awaiting payment.
- **PAID** — payment confirmed.
- **PROCESSING** — the vendor is preparing your order.
- **SHIPPED** and **OUT_FOR_DELIVERY** — in transit.
- **DELIVERED** — delivered by the fulfilment path.
- **COMPLETED** — the order is closed.
- **CANCELLED** and **REFUNDED** — the order did not proceed.

Use [Track order](/track-order) to see where an order currently sits.

## 5. Understand buyer protection

When a payment is confirmed, WMPC holds the money in **escrow** rather than releasing it to the vendor immediately. Escrow is released after the protection window that follows delivery confirmation. If something goes wrong, the hold can be frozen while the case is reviewed.

Practical consequences:

1. Confirm delivery only when the item actually arrived and matches the listing.
2. Report a problem before the protection window closes — open a [return](/returns) or contact [customer care](/help).
3. Keep the order in the platform. Screenshots help, but an order record helps more.

## 6. Save the paper trail

Every order keeps its own record: items, amounts, payment method, status history and messages. If you need support, the order number is the fastest way to get a useful answer.

## A short pre-checkout checklist

- [ ] Store verified and has genuine reviews
- [ ] Variant, quantity and stock confirmed
- [ ] Delivery timeline realistic for my location
- [ ] Returns policy read
- [ ] Paying inside WMPC checkout, not by private transfer

Shopping safely is mostly about using the protections that already exist. If you are unsure about a step, the [Help Center](/help) explains each one in more detail.`,
  },
  {
    slug: 'opening-your-store-on-wmpc-seller-guide',
    title: 'Opening your store on WMPC: a step-by-step seller guide',
    categorySlug: 'tips-advice',
    excerpt:
      'From vendor registration to your first published listing — what the onboarding flow asks for and how to prepare before you start.',
    tags: ['selling', 'vendor onboarding', 'store setup', SAMPLE_TAG],
    cover: '/images/blog/seller-guide.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 16,
    body: `# Opening your store on WMPC

WMPC vendors do not just list products — they run a storefront with its own branding, policies, fulfilment settings and analytics. This guide explains the path from registration to a published listing, and what to prepare so each step is quick.

![A seller preparing a storefront](/images/blog/seller-guide.png)

## Before you begin

Assemble these details first:

- **Business identity** — the trading name customers will see, plus a short description of what you sell.
- **Contact and location** — where you ship from and where you can deliver to.
- **Product material** — clear photos, honest descriptions, prices, stock levels and variant options (size, colour, pack size).
- **Delivery and returns policy** — realistic timelines and the conditions under which you accept returns.

You can start as a draft and refine later; nothing is published until you publish it.

## Step 1 — Create your account and vendor profile

Register, then complete the vendor profile. Your profile is what customers see on your store page: brand name, logo, banner and description. Vendors who complete this step convert better because buyers can see who they are dealing with.

## Step 2 — Work through onboarding

The vendor onboarding flow tracks each requirement as a step and shows what is still missing. It covers identity, payout details, store settings and policy acknowledgements. Steps are saved as you go, so you can leave and return without losing progress.

## Step 3 — Configure store settings

Store settings are grouped by area — branding, contact details, delivery zones, returns, notifications and more. Two settings deserve attention on day one:

1. **Delivery zones.** Only promise delivery where you can actually fulfil it.
2. **Notification preferences.** Order and message alerts are how you find out a customer needs you.

## Step 4 — Add products

You can create products one at a time or in bulk. Each product needs:

- a title customers would search for,
- a description that answers the questions a buyer would ask in a shop,
- at least one clear image,
- a price and a stock level,
- a category, so it appears in the right part of the marketplace.

Bulk CSV upload is available for larger catalogues. Keep a clean source file — re-importing is much easier when the columns match the template exactly.

## Step 5 — Publish and take the first order

When a customer checks out, the order appears in your fulfilment queue with its payment already confirmed. Ship within your stated window and keep the order status updated — customers see the same statuses you do, and accurate updates reduce support messages.

Revenue settles to your vendor balance through the platform's settlement process; the money is held in escrow until the buyer protection window completes, which is why delivery confirmation matters to you as well.

## Step 6 — Use the tools after launch

Your dashboard includes analytics, coupons and flash sales, promotions, affiliate settings, bulk upload, kitchen/fulfilment views for food vendors, and store-level performance reporting. Start with one or two levers rather than all of them: a well-photographed catalogue and reliable delivery will outperform any promotion.

## Common first-month mistakes

- Overstating stock, then cancelling orders.
- Leaving delivery zones wider than the courier actually covers.
- Ignoring messages — response time is visible to buyers.
- Publishing thin descriptions that force buyers to guess.

When you are ready, [start selling](/sell). If a step is unclear, the [Help Center](/help) covers account, store and order questions in detail.`,
  },
  {
    slug: 'wallet-escrow-and-refunds-explained',
    title: 'Wallet, escrow and refunds on WMPC — explained',
    categorySlug: 'buying-guides',
    excerpt:
      'What happens to your money between paying and receiving: escrow holds, release windows, refunds and the wallet ledger behind them.',
    tags: ['payments', 'escrow', 'wallet', 'refunds', SAMPLE_TAG],
    cover: '/images/blog/money-flow.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 11,
    body: `# Wallet, escrow and refunds on WMPC

Most payment questions come down to one: *where is my money right now?* WMPC answers that with three separate ideas — your wallet, escrow, and the refund path. They are related, but not the same thing.

![Following a payment from checkout to settlement](/images/blog/money-flow.png)

## Your wallet

The WMPC wallet is a prepaid balance attached to your account. You can top it up and use it at checkout alongside other enabled payment methods. Every movement is recorded in a ledger — a credit when money comes in, a debit when an order is paid — so the balance is always the sum of its history rather than a single editable number.

Balances are private. They are only visible to you when signed in.

## Escrow: the part that protects buyers and sellers

When you pay for an order, the vendor does not receive the money immediately. It is held in **escrow**, which is a dedicated hold linked to that order. The vendor can see that the order is paid, but the funds are not yet theirs to withdraw.

Escrow is released on a protection schedule that follows delivery confirmation. If the order is disputed, the hold can be frozen while the case is reviewed.

This is the trade both sides make:

- **Buyers** get time to confirm the item arrived as described.
- **Sellers** get proof that the payment is real and reserved for them.

## What happens when something goes wrong

If an item is missing, damaged or materially different from the listing, the order has to leave the normal happy path. The refund path works like this:

1. You report the problem against the order — via [returns](/returns) or customer care.
2. The order status is reviewed, and the escrow hold can be frozen so it cannot settle in the meantime.
3. Once agreed, the refund is processed back through the original payment path where possible, or to your wallet.
4. The order is marked **REFUNDED**, and the ledger records the reversal.

Refunds take the same route as the payment. That is slower than inventing a new transfer, but it keeps the audit trail intact and prevents double payment.

## Order statuses that touch money

- **PENDING** — order created, no money moved.
- **PAID** — payment confirmed; escrow hold created.
- **DELIVERED** — delivery confirmed; the protection window starts.
- **COMPLETED** — protection window finished, escrow released to the vendor.
- **REFUNDED** — money returned and the hold reversed.

You can follow the state of any order in [Track order](/track-order).

## Practical habits

- Top up your wallet deliberately — treat it as a budget, not a credit line.
- Check the payment method on the order receipt if you are unsure how you paid.
- Keep disputes inside the order record: it is the only version of events both sides can see.
- If a refund is due, ask for the order reference before anything else.

More detail is available in the [Help Center](/help), including what to do if a payment fails or an order is stuck between statuses.`,
  },
  {
    slug: 'bidding-in-wmpc-auctions',
    title: 'Bidding in WMPC auctions: how a winning bid becomes an order',
    categorySlug: 'buying-guides',
    excerpt:
      'Reserve prices, anti-sniping extensions and payment deadlines — how the auction mechanic works, and what happens the moment you win.',
    tags: ['auctions', 'bidding', SAMPLE_TAG],
    cover: '/images/blog/auctions.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 7,
    body: `# Bidding in WMPC auctions

Auctions on WMPC are a purchase mode on an ordinary product, not a separate marketplace. That one design decision answers most questions about how they behave.

![Bidding on a live WMPC auction](/images/blog/auctions.png)

## Bids do not move money

Placing a bid **holds, freezes or charges nothing**. Your wallet balance is untouched while an auction is running. Money only moves after you win, when the auction creates a real WMPC order with a payment deadline.

That means you can bid without a wallet top-up — but it also means winning is a commitment. If you cannot pay within the deadline, the next eligible bidder is given the opportunity instead.

## The basic shape of an auction

- The vendor lists a product as an auction with a starting price, a minimum increment and an end time.
- Some auctions set a **reserve price**: the lowest price at which the vendor is willing to sell. Bids below the reserve are valid bids, but they do not win.
- When the clock runs out, the highest eligible bidder is determined.

## Anti-sniping extensions

Auctions that end in the last few seconds are frustrating for everyone. To keep them fair, a bid placed inside the closing window extends the end time by a short interval and resets the window, up to a configured maximum number of extensions. The extension is applied in the same transaction as the bid, so an accepted bid is never silently invalidated by a clock change.

## After you win

Winning produces a normal order:

1. A winner record and a payment deadline are created.
2. You are notified with the amount due.
3. Pay through the standard checkout payment path.
4. The order then behaves like any other: escrow hold, fulfilment, delivery confirmation and settlement.

From that point, the [buyer's checklist](/blog/shopping-safely-on-wmpc-buyer-checklist) applies unchanged — because it is the same order system.

## If the highest bidder does not pay

The order cannot sit unpaid forever. When the payment deadline passes, the auction can move to a fallback bidder, following the same eligibility rules. Vendors are notified so they can decide what to do with the listing.

## Practical bidding habits

- Read the reserve and increment before bidding, not after.
- Decide your ceiling first; extensions reward patience, not panic.
- Remember a win is a purchase commitment.
- Watch the auction from [Auctions](/auctions) rather than refreshing a product page.

Auctions reuse the platform's fraud signals, notifications and audit records, so disputes are handled through the same channels as any order.`,
  },
  {
    slug: 'gift-cards-on-wmpc',
    title: 'Gift cards on WMPC: buying, redeeming and checking your balance',
    categorySlug: 'tips-advice',
    excerpt:
      'How WMPC gift cards work, where they can be spent, how to redeem a code, and why balances are only visible to you.',
    tags: ['gift cards', 'gifting', SAMPLE_TAG],
    cover: '/images/blog/gift-cards.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 4,
    body: `# Gift cards on WMPC

A gift card is the simplest way to give someone a choice instead of an object. Here is how the WMPC version works end to end.

![Gift cards for every occasion](/images/blog/gift-cards.png)

## What a gift card is

A WMPC gift card is a stored value redeemable against eligible products, services and subscriptions on the marketplace. Denominations, delivery method and any expiry are shown on the card **before** purchase and remain available in your account afterwards.

Digital cards can be personalised and delivered to a recipient's email address, which makes them a practical option for birthdays, thank-yous and corporate rewards.

## Buying one

1. Choose the denomination and, where offered, a design.
2. Add a recipient email and an optional message.
3. Pay through the normal checkout path.
4. The card is issued to the recipient, and the purchase appears in your orders.

Corporate gifting — bulk issuance, approval workflows and consolidated reporting — is handled through the [partners](/partners) team rather than one card at a time.

## Redeeming a card

Open [Gift cards](/gift-cards) and sign in. The redemption step accepts your card code and applies it to your account balance or the order you are paying for, depending on the card type. If a card covers only part of an order, the remainder is paid with your normal payment method.

## Checking your balance

Balances are private and only shown to a signed-in owner. That is deliberate: a card code is effectively a bearer instrument, so the balance must never be visible to a signed-out visitor or to anyone who merely knows the code.

## Where can a card be spent?

On eligible products, services and subscriptions across the marketplace, subject to the card's terms. Some categories are excluded by policy — for example, cards cannot normally be used to buy another gift card. The card terms, not a guess, decide.

## What happens if a card is lost

Because balances are tied to your account and the card record, contact [customer care](/help) with the order reference rather than sharing the code publicly. Treat a card code like cash: anyone who redeems it first will own the balance.

## A quick summary

- Buy a card in the [gift card marketplace](/gift-cards).
- Redeem it while signed in.
- Check the balance in your account, never in a chat message.
- Spend it on eligible items; read the terms for exclusions.

If you are buying for a team, ask about corporate gifting — it comes with reporting that individual cards cannot provide.`,
  },
  {
    slug: 'what-the-wmpc-journal-publishes',
    title: 'What the WMPC Journal publishes — and how to share your story',
    categorySlug: 'marketplace-news',
    excerpt:
      'The editorial scope of the WMPC Journal: buying guides, vendor stories, marketplace announcements and practical advice — and how vendors can pitch a story.',
    tags: ['editorial', 'community', SAMPLE_TAG],
    cover: '/images/blog/journal-policy.png',
    status: 'PUBLISHED',
    publishedOffsetDays: 1,
    body: `# What the WMPC Journal publishes

The WMPC Journal is the marketplace's own publication. It exists to answer the questions buyers and sellers actually ask, in more depth than a product page or a help article can manage.

![The WMPC Journal](/images/blog/journal-policy.png)

## The four sections

**Buying Guides** — how to choose, compare and buy well: category explainers, safety checklists, payment and delivery basics.

**Vendor Stories** — how real sellers build their stores: how they started, what changed after their first hundred orders, what they wish they had known. These are published with the vendor's participation, never invented.

**Marketplace News** — platform announcements that affect how you buy or sell: new features, policy changes, important operational notices.

**Tips & Advice** — practical, repeatable advice for running a store or getting more from an order.

## What we do not publish

- Unverified claims about individual vendors, orders or disputes.
- Invented testimonials, invented authors or fake publication dates.
- Market "news" we cannot attribute to a real source.
- Content that reveals private customer or seller information.

If an article is sample content on a new installation, it says so. Readers should never have to guess whether a story is real.

## How vendors can pitch a story

Vendor stories start with a short submission:

1. **Who you are** — your store name and what you sell.
2. **The story in one paragraph** — the decision, pivot or lesson you want to share.
3. **What you can support it with** — photos of your products or workspace, and numbers you are comfortable publishing.

Submit it through [customer care](/help) with "Journal pitch" in the subject. An editor will reply if the story fits. Being featured is never paid placement, and a pitch being declined is not a judgment on your store.

## How articles are produced

Articles are written and edited in the WMPC admin dashboard. Drafts are private, publication can be scheduled, and unpublishing an article removes it from the public blog and the sitemap. Corrections are made to the published article with its original publication date preserved.

## Reading the blog

Every published article shows its author, publication date, category and estimated reading time. You can search the archive and filter by category from the [Blog](/blog).`,
  },
  {
    slug: 'vendor-onboarding-notes-draft-example',
    title: 'Working notes: vendor onboarding checklist (draft example)',
    categorySlug: 'vendor-stories',
    excerpt:
      'A draft kept private on purpose — it demonstrates how unpublished work stays invisible on WMPC even though it exists in the dashboard.',
    tags: ['draft', 'internal', SAMPLE_TAG],
    cover: null,
    status: 'DRAFT',
    publishedOffsetDays: null,
    body: `# Working notes: vendor onboarding checklist

This is a **draft**. It is stored in the CMS and visible in Dashboard → Blog, but it is not reachable from the public blog, search, feeds or sitemap.

Use it as a scratchpad pattern:

- Outline the story before writing it.
- Collect quotes and permissions before publishing.
- Publish only when the facts are checked.

When the article is ready, an editor sets the status to **Published** and can schedule it for a future date.`,
  },
  {
    slug: 'preparing-your-store-for-the-holiday-season',
    title: 'Preparing your store for the holiday shopping season',
    categorySlug: 'tips-advice',
    excerpt:
      'A scheduled article: stock, fulfillment timelines, delivery zones and support cover — the checks worth doing before peak season.',
    tags: ['selling', 'operations', SAMPLE_TAG],
    cover: '/images/blog/holiday-prep.png',
    status: 'PUBLISHED',
    // Scheduled: published with a future timestamp, so it stays private until
    // that date. Demonstrates scheduled publishing on a fresh install.
    publishedOffsetDays: 21,
    scheduled: true,
    body: `# Preparing your store for the holiday shopping season

Peak season does not reward the biggest catalogue; it rewards the store that can still deliver on time when order volume triples. This checklist is written to be done in an afternoon.

![Preparing a store for peak season](/images/blog/holiday-prep.png)

## 1. Stock reality check

Count what you can actually ship this week. A listing that goes out of stock mid-season costs more than a listing that was never promoted, because it burns the customer relationship and the search ranking at the same time.

## 2. Delivery timelines you can keep

Re-read every delivery zone and timeline. Carrier networks slow down in peak weeks. If your promise is "2–3 days" in normal conditions, widen it for the season or narrow your zones. Customers forgive a slower promise; they do not forgive a broken one.

## 3. Fulfilment capacity

Decide who packs orders when volume spikes, and what happens on the days you cannot. The fulfilment queue shows paid orders waiting to ship — the goal is that queue never becomes the reason for a delay.

## 4. Support cover

Most holiday messages are simple: where is my order, can I change the address, is this arriving before the date. Publish clear answers in your store policy and the volume drops. Answer message threads within your stated window.

## 5. Promotions, planned in advance

Coupons and flash sales are easy to launch and easy to over-commit. Set a budget per promotion, check the discount against your margin, and schedule it rather than launching in a rush.

## 6. A dry run

Place a small test order through your own store, from cart to delivery confirmation. It catches the things documentation cannot: a missing shipping zone, a broken image, a status that never updates.

## The week before

- Confirm stock levels are accurate.
- Confirm delivery windows include buffer.
- Confirm someone is monitoring messages.
- Confirm your returns policy still matches reality.

Seasons end; a reputation for reliable delivery does not.`,
  },
  ...additionalBlogArticles(SAMPLE_TAG),
].map((article) => ({
  ...article,
  // Retain the previous seed default for the guarded local-preview upgrade;
  // custom covers and other editorial changes must never be overwritten.
  previousCover: article.cover,
  cover: SAMPLE_COVERS[article.slug] ?? article.cover,
}));
