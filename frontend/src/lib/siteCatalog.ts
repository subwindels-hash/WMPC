import type { Metadata } from 'next';

/**
 * WMPC site catalog — the single source of truth for every customer-facing
 * page in the marketplace: the global top menu, the "All pages" mega menu,
 * the footer columns, the /all-pages directory, the sitemap and each page's
 * title/description/SEO metadata.
 *
 * Rules encoded here:
 *   • `menu: true`   — appears in the generated mega menu + footer.
 *   • `authOnly`     — never rendered for signed-out visitors (wallet,
 *                      orders, messages, profile, seller tools). Enforced by
 *                      `visibleLinks()` in lib/navigation.ts and re-checked
 *                      by ProtectedRoute on the page itself.
 *   • No internal delivery language ("Step 123", "Batch 2", "v4.8") ever
 *     belongs in this catalog: it powers customer-facing UI only.
 *   • Wallet is `authOnly` everywhere. Guests must never see a wallet link,
 *     balance or wallet surface.
 */

export type PageGroup =
  | 'Shop'
  | 'Services & Experiences'
  | 'Sell & Grow'
  | 'Company'
  | 'Platform'
  | 'Help & Legal'
  | 'My Account';

export interface SitePage {
  href: string;
  label: string;
  group: PageGroup;
  description: string;
  /** Render in the generated mega menu + footer. */
  menu?: boolean;
  /** Signed-in visitors only. Wallet, orders and account tools. */
  authOnly?: boolean;
  /** Highlighted in the top menu. */
  featured?: boolean;
  /** Small badge rendered next to the label in menus. */
  badge?: string;
}

/** Ordered groups used by the mega menu, footer and /all-pages directory. */
export const PAGE_GROUPS: PageGroup[] = [
  'Shop',
  'Services & Experiences',
  'Sell & Grow',
  'Company',
  'Platform',
  'Help & Legal',
  'My Account',
];

/**
 * Every public customer-facing page. The first block is menu-worthy; the
 * enterprise capability pages at the bottom stay reachable through the
 * /all-pages directory and XML sitemap without crowding the storefront menu.
 */
export const SITE_PAGES: SitePage[] = [
  // ── Shop ────────────────────────────────────────────────────────────────
  { href: '/products', label: 'Shop all products', group: 'Shop', description: 'Browse verified products from trusted vendors across every WMPC category, with buyer protection and tracked delivery.', menu: true, featured: true },
  { href: '/software', label: 'Software store', group: 'Shop', description: 'Buy licensed software from verified vendors — business, accounting, CRM, antivirus, design and developer tools delivered digitally with license keys.', menu: true, badge: 'NEW' },
  { href: '/products/top-selling', label: 'Top selling products', group: 'Shop', description: 'Best sellers ranked by real sales — the most-ordered products across paid and delivered WMPC orders.', menu: false },
  { href: '/auctions', label: 'Live auctions', group: 'Shop', description: 'Bid on products from WMPC vendors in live auctions with transparent timers and secure checkout.', menu: true, featured: true },
  { href: '/cars', label: 'Cars & Vehicles', group: 'Shop', description: 'New and used cars, SUVs, trucks and electric vehicles from reviewed sellers and dealerships.', menu: true, featured: true },
  { href: '/cars/parts', label: 'Vehicle parts and bicycles', group: 'Shop', description: 'Find car, motorcycle and bicycle parts that fit, and buy bicycles.', menu: false, featured: false },
  { href: '/cars/search', label: 'Search vehicles', group: 'Shop', description: 'Filter vehicles by make, price, mileage, condition and location.', menu: false, featured: false },
  { href: '/categories', label: 'Categories', group: 'Shop', description: 'Explore every marketplace department — electronics, fashion, home, beauty, agriculture, services and more.', menu: true, featured: true },
  { href: '/deals', label: 'Deals & flash sales', group: 'Shop', description: 'Live discounts, flash sales and limited-time offers from verified WMPC vendors.', menu: true, featured: true, badge: 'HOT' },
  { href: '/store', label: 'Stores & vendors', group: 'Shop', description: 'Discover verified storefronts, local sellers and global brands trading on WMPC.', menu: true, featured: true },
  { href: '/food-vendors', label: 'Food vendors', group: 'Shop', description: 'Order hot meals, local dishes, groceries and drinks from verified food vendors near you with quick local delivery. The dedicated food department: restaurants, bakeries, catering and grocery.', menu: true, featured: true, badge: 'NEW' },
  { href: '/food', label: 'Food', group: 'Shop', description: 'Redirects to the Food Vendors department page.', menu: false },
  { href: '/gift-cards', label: 'Gift cards', group: 'Shop', description: 'Buy, send and redeem WMPC gift cards for birthdays, celebrations and corporate rewards.', menu: true, featured: true },
  { href: '/plans', label: 'Plans & pricing', group: 'Shop', description: 'Compare WMPC membership plans — free, monthly, quarterly and annual — with wallet billing and prorated plan changes.', menu: true },
  { href: '/subscriptions', label: 'Subscriptions', group: 'Shop', description: 'Manage your membership, pause or cancel billing, switch plans and review every invoice in one place.', menu: true },
  { href: '/live', label: 'Live shopping', group: 'Shop', description: 'Watch live shopping shows, product launches and creator events — then buy while you watch.', menu: true, featured: true },
  { href: '/events', label: 'Events & tickets', group: 'Shop', description: 'Discover conferences, concerts, workshops and virtual events with secure ticket checkout.', menu: true, featured: true },
  { href: '/search', label: 'Search', group: 'Shop', description: 'Search the full WMPC catalogue by text, voice or image across products, vendors and services.', menu: true },
  { href: '/recommendations', label: 'Recommended for you', group: 'Shop', description: 'Personalised product discovery powered by your shopping activity and WMPC recommendations.', menu: true },
  { href: '/animal-livestock', label: 'Animals & livestock', group: 'Shop', description: 'Buy livestock, poultry, aquaculture and farm supplies from verified agricultural vendors.', menu: true },
  { href: '/installments', label: 'Buy now, pay later', group: 'Shop', description: 'Split eligible purchases into installments with transparent schedules and no hidden fees.', menu: true },
  { href: '/pharmacy', label: 'Pharmacy & healthcare', group: 'Shop', description: 'Prescription and over-the-counter medicines, health products and clinical services from verified pharmacies, clinics and licensed professionals — only where the country is enabled.', menu: true, featured: true, badge: 'NEW' },
  { href: '/pharmacy/providers', label: 'Verified healthcare providers', group: 'Shop', description: 'Pharmacies, clinics, doctors and pharmacists whose licences WMPC has reviewed — with the verification actually recorded, not a badge to buy.', menu: true },
  { href: '/pharmacy/services', label: 'Healthcare services', group: 'Shop', description: 'Consultations, screenings and clinic appointments delivered by independently licensed professionals.', menu: false },
  { href: '/pharmacy/prescriptions', label: 'My prescriptions', group: 'Shop', description: 'Submit a prescription, follow its pharmacist review and control who may see your health records.', menu: true, authOnly: true },
  { href: '/pharmacy/apply', label: 'Healthcare provider verification', group: 'Sell & Grow', description: 'Pharmacies, distributors, clinics and licensed professionals apply, submit licences and become verified to sell healthcare on WMPC.', menu: true },
  { href: '/pharmacy/support', label: 'Report a healthcare concern', group: 'Help & Legal', description: 'Report a suspected counterfeit, unsafe medicine, unsafe clinical service or a licence concern — no account required.', menu: false },
  { href: '/health', label: 'WMPC Health', group: 'Shop', description: 'The unified WMPC Health destination — pharmacy, verified providers, consultations, wellness, benefits, education and the Health Assistant.', menu: true, featured: true, badge: 'NEW' },
  { href: '/health/consultations', label: 'Consultations & appointments', group: 'Shop', description: 'Book in-person or virtual consultations with verified doctors, clinics and pharmacists where legally enabled.', menu: true },
  { href: '/health/wellness', label: 'Wellness programmes', group: 'Shop', description: 'Coaching, nutrition, screening and activity programmes from verified healthcare providers.', menu: true },
  { href: '/health/benefits', label: 'Health benefits & insurance', group: 'Shop', description: 'Honest information about insurer and HMO cover on WMPC — what is integrated today and how reimbursement works.', menu: true },
  { href: '/health/education', label: 'Health education', group: 'Shop', description: 'Short general-information health articles for patients, with guidance on when to seek professional care.', menu: true },
  { href: '/health/assistant', label: 'WMPC Health Assistant', group: 'Shop', description: 'General health education and navigation help. Never diagnoses, prescribes, or replaces professional medical care.', menu: true },
  { href: '/health/how-it-works', label: 'How WMPC Health works', group: 'Shop', description: 'The full workflow: verification, prescription review, consent, booking, payment and safety reporting.', menu: false },
  { href: '/health/faq', label: 'WMPC Health FAQ', group: 'Help & Legal', description: 'Medicines, consultations, insurance, privacy and country availability — answered plainly.', menu: true },
  { href: '/bookings', label: 'Appointments & bookings', group: 'Shop', description: 'Book appointments, consultations, services and experiences from WMPC professionals.', menu: true },
  { href: '/marketplaces', label: 'Connected marketplaces', group: 'Shop', description: 'Shop across WMPC’s federated marketplace network and regional storefronts.', menu: false },

  // ── Services & Experiences ─────────────────────────────────────────────
  { href: '/professional-services', label: 'Other services', group: 'Services & Experiences', description: 'Discover local and international providers for digital, professional, business, home, technical, consulting, educational, personal and specialised services.', menu: true, featured: true },
  { href: '/services', label: 'All services', group: 'Services & Experiences', description: 'Professional services, utilities, digital products and everyday essentials in one place.', menu: true, featured: true },
  { href: '/services/government', label: 'Government services & payments', group: 'Services & Experiences', description: 'Nigerian federal, state, FCT and local government services from WMPC Other Services. Only provider-confirmed services are payable; everything else is clearly marked unavailable.', menu: true },
  { href: '/services/government/payments', label: 'My government payments', group: 'Services & Experiences', description: 'Your WMPC government payment history and WMPC confirmation receipts. WMPC receipts confirm provider-verified payments; official agency receipts are issued by the agencies themselves.', menu: false, authOnly: true },
  { href: '/services/private-security', label: 'Private Security Hire', group: 'Services & Experiences', description: 'Hire licensed, WMPC-verified private security providers with escrow-protected payment.', menu: true },
  { href: '/services/private-security/request', label: 'Request security personnel', group: 'Services & Experiences', description: 'Describe your assignment and receive quotations from verified security providers.', menu: false, authOnly: true },
  { href: '/services/private-security/my', label: 'My security hires', group: 'My Account', description: 'Review security quotations, track assignments and confirm completion.', menu: true, authOnly: true },
  { href: '/services/flights', label: 'Flights & travel', group: 'Services & Experiences', description: 'Search multi-airline fares and book secure flight itineraries with WMPC protection.', menu: true },
  { href: '/flights', label: 'Search flights', group: 'Services & Experiences', description: 'Compare live domestic and international supplier fares, cabin classes and flexible dates before you book.', menu: true },
  { href: '/flights/book', label: 'Flight checkout', group: 'Services & Experiences', description: 'Enter passenger and contact details, pay securely and receive your e-ticket.', menu: false, authOnly: true },
  { href: '/flights/bookings', label: 'My flight bookings', group: 'Services & Experiences', description: 'Download e-tickets, review itineraries and request cancellations, refunds or reschedules.', menu: false, authOnly: true },
  { href: '/services/voice', label: 'Voice calling', group: 'Services & Experiences', description: 'Make secure in-app voice calls to vendors, creators and support teams.', menu: false },
  { href: '/b2b', label: 'B2B sourcing', group: 'Services & Experiences', description: 'Wholesale sourcing, request-for-quote workflows and enterprise procurement on WMPC.', menu: true },
  { href: '/procurement', label: 'Procurement', group: 'Services & Experiences', description: 'Plan, approve and track business purchasing with policy-controlled procurement workflows.', menu: false },
  { href: '/logistics', label: 'Logistics network', group: 'Services & Experiences', description: 'Connect with delivery partners and manage fulfilment across the WMPC logistics network.', menu: false },
  { href: '/delivery', label: 'Delivery & fulfilment', group: 'Services & Experiences', description: 'Track deliveries, manage shipment jobs and monitor fulfilment performance.', menu: true },
  { href: '/learning', label: 'Learning & certification', group: 'Services & Experiences', description: 'Courses, learning paths and professional certifications for buyers, creators and vendors.', menu: true },
  { href: '/library', label: 'Digital library', group: 'Services & Experiences', description: 'Access purchased ebooks, courses, downloads and licensed digital assets.', menu: true },
  { href: '/smm', label: 'Social media services', group: 'Services & Experiences', description: 'Order managed social media growth services with transparent pricing and live order tracking.', menu: true },
  { href: '/telegram-mini-app', label: 'Telegram shopping', group: 'Services & Experiences', description: 'Shop, track orders and manage your WMPC account inside the Telegram mini app.', menu: true },
  { href: '/external-gift-card-payments', label: 'External gift cards', group: 'Services & Experiences', description: 'Browse gift cards from connected global brands with secure delivery and settlement.', menu: true },
  { href: '/gift-cards/external', label: 'Gift card marketplace', group: 'Services & Experiences', description: 'Buy gift cards from international brands and have them delivered instantly.', menu: false },

  // ── Sell & Grow ────────────────────────────────────────────────────────
  { href: '/sell', label: 'Sell on WMPC', group: 'Sell & Grow', description: 'Open your storefront, list products and services, and reach buyers in supported markets worldwide.', menu: true, featured: true },
  { href: '/vendor', label: 'Vendor hub', group: 'Sell & Grow', description: 'Manage your products, orders, payouts and storefront performance from one place.', menu: true, authOnly: true },
  { href: '/creator', label: 'Creator hub', group: 'Sell & Grow', description: 'Publish digital products, courses and content and earn from the WMPC creator economy.', menu: true },
  { href: '/affiliate', label: 'Affiliate programme', group: 'Sell & Grow', description: 'Earn commissions by recommending WMPC products, stores and services.', menu: true },
  { href: '/partners', label: 'Partners', group: 'Sell & Grow', description: 'Technology, payment, logistics and enterprise partners building with WMPC.', menu: true },
  { href: '/software-licensing', label: 'Software licensing', group: 'Sell & Grow', description: 'Discover licensed software, manage purchases and verify WMPC software licenses.', menu: true },
  { href: '/app-store', label: 'App store', group: 'Sell & Grow', description: 'Discover apps, extensions and integrations that extend the WMPC marketplace.', menu: true },
  { href: '/developer', label: 'Developer platform', group: 'Sell & Grow', description: 'Reviewed REST v1 API documentation and account-owned key management.', menu: true },
  { href: '/developer/licensing/v1', label: 'Licensing API', group: 'Sell & Grow', description: 'Pair installations, interpret decisions and explore licensing v1 examples.' },
  { href: '/developer/api', label: 'API Documentation', group: 'Sell & Grow', description: 'Reviewed REST v1 endpoints, authentication, schemas and integration examples.' },
  { href: '/developer/sms', label: 'SMS API guide', group: 'Sell & Grow', description: 'Quote, send and track transactional or promotional SMS campaigns through the reviewed WMPC SMS API.' },
  { href: '/theme-studio', label: 'Theme studio', group: 'Sell & Grow', description: 'Customise storefront themes, sections and brand experiences for your store.', menu: true },
  { href: '/integration-marketplace', label: 'Integration marketplace', group: 'Sell & Grow', description: 'Connect WMPC with the business tools your team already uses.', menu: true },
  { href: '/agent-marketplace', label: 'AI agent marketplace', group: 'Sell & Grow', description: 'Install verified AI agents and extensions for commerce, support and operations.', menu: true },
  { href: '/identity-verification', label: 'Identity verification', group: 'Sell & Grow', description: 'Verify customers, vendors and businesses with trusted identity providers.', menu: true },
  { href: '/government', label: 'Government & public sector', group: 'Sell & Grow', description: 'Compliant procurement and marketplace infrastructure for public-sector organisations.', menu: true },
  { href: '/organizations', label: 'Organizations', group: 'Sell & Grow', description: 'Create and manage multi-user business organisations, teams and permissions.', menu: true },

  // ── Company ────────────────────────────────────────────────────────────
  { href: '/about', label: 'About WMPC', group: 'Company', description: 'The story, mission and standards behind Windels Marketplace Community.', menu: true },
  { href: '/blog', label: 'Blog & stories', group: 'Company', description: 'Marketplace stories, buying guides, vendor journeys and product news.', menu: true, featured: true },
  { href: '/forum', label: 'Community forum', group: 'Company', description: 'Ask questions, share experience and connect with the WMPC community.', menu: true },
  { href: '/community-platform', label: 'Community platform', group: 'Company', description: 'Groups, discussions, events and knowledge sharing across the WMPC community.', menu: true },
  { href: '/trust-reputation', label: 'Trust & safety', group: 'Company', description: 'How WMPC verifies vendors, protects buyers and keeps the marketplace safe.', menu: true },
  { href: '/certifications', label: 'Certifications', group: 'Company', description: 'The security, compliance and platform certifications WMPC maintains.', menu: true },
  { href: '/global-readiness', label: 'Global readiness', group: 'Company', description: 'How WMPC supports multiple countries, currencies, languages and tax regimes.', menu: true },
  { href: '/contact', label: 'Contact us', group: 'Company', description: 'Reach customer support, vendor support, partnerships and press teams.', menu: true, featured: true },
  { href: '/accessibility', label: 'Accessibility', group: 'Company', description: 'Our accessibility commitment, WCAG 2.2 work and inclusive shopping features.', menu: true },
  { href: '/all-pages', label: 'All pages', group: 'Company', description: 'The complete WMPC site directory — every customer page, service and platform capability in one index.', menu: false },
  { href: '/design-system', label: 'Design system', group: 'Company', description: 'The WMPC design language, components and accessibility standards.', menu: false },
  { href: '/engineering-blueprint', label: 'Engineering blueprint', group: 'Company', description: 'How the WMPC platform is architected, operated and scaled.', menu: false },
  { href: '/innovation-lab', label: 'Innovation lab', group: 'Company', description: 'Experiments and emerging technology pilots across the marketplace.', menu: false },

  // ── Platform ───────────────────────────────────────────────────────────
  { href: '/ai-agent', label: 'WMPC AI agent', group: 'Platform', description: 'Your AI shopping and operations assistant across the WMPC marketplace.', menu: true },
  { href: '/ai-agents', label: 'AI agent OS', group: 'Platform', description: 'The agent platform powering marketplace operations, support and discovery.', menu: true },
  { href: '/ai-commerce-assistant', label: 'AI commerce assistant', group: 'Platform', description: 'Conversational commerce grounded in verified orders, products and policies.', menu: true },
  { href: '/ai-models', label: 'AI models', group: 'Platform', description: 'Model management, evaluation and governance for WMPC AI services.', menu: true },
  { href: '/marketplace-governance', label: 'Marketplace governance', group: 'Platform', description: 'Listing standards, enforcement and marketplace policy governance.', menu: true },
  { href: '/learning-kb', label: 'Knowledge base', group: 'Platform', description: 'Guides, playbooks and self-service help for merchants and customers.', menu: true },
  { href: '/digital-identity', label: 'Digital identity', group: 'Platform', description: 'Portable digital credentials and identity infrastructure for the marketplace.', menu: true },
  { href: '/data-platform', label: 'Data platform', group: 'Platform', description: 'Analytics, data pipelines and governed data products across WMPC.', menu: false },
  { href: '/data-mesh', label: 'Data mesh', group: 'Platform', description: 'Domain-owned data products, contracts and governance at marketplace scale.', menu: false },
  { href: '/data-governance', label: 'Data governance', group: 'Platform', description: 'Privacy, retention and classification controls for marketplace data.', menu: false },
  { href: '/commerce-engine', label: 'Commerce engine', group: 'Platform', description: 'The product, pricing and merchandising engine behind WMPC stores.', menu: false },
  { href: '/backup', label: 'Backup & recovery', group: 'Platform', description: 'Resilience, disaster recovery and business-continuity capabilities.', menu: false },
  { href: '/branding', label: 'Brand standards', group: 'Platform', description: 'WMPC brand assets, lockups and usage standards.', menu: false },
  { href: '/business-rules', label: 'Business rules', group: 'Platform', description: 'Configurable decision rules for pricing, risk and marketplace operations.', menu: false },
  { href: '/calendar', label: 'Scheduling', group: 'Platform', description: 'Calendar and scheduling infrastructure for bookings and services.', menu: false },
  { href: '/cms', label: 'Content studio', group: 'Platform', description: 'Create and publish marketplace content, landing pages and campaigns.', menu: false },
  { href: '/collaboration', label: 'Collaboration', group: 'Platform', description: 'Workspaces, meetings and real-time collaboration for marketplace teams.', menu: false },
  { href: '/command-center', label: 'Command center', group: 'Platform', description: 'A unified operations console for monitoring and running the marketplace.', menu: false },
  { href: '/content-intelligence', label: 'Content intelligence', group: 'Platform', description: 'Media processing, moderation and content understanding across WMPC.', menu: false },
  { href: '/contracts-clm', label: 'Contract lifecycle', group: 'Platform', description: 'Draft, approve, sign and manage vendor and partner contracts.', menu: false },
  { href: '/crm', label: 'CRM & customer 360', group: 'Platform', description: 'A unified view of customer relationships, support and lifetime value.', menu: false },
  { href: '/decision-management', label: 'Decision management', group: 'Platform', description: 'Decision tables and rule automation for consistent marketplace decisions.', menu: false },
  { href: '/delivery-framework', label: 'Delivery framework', group: 'Platform', description: 'Delivery orchestration, service levels and shipment tracking.', menu: false },
  { href: '/digital-twin', label: 'Digital twin', group: 'Platform', description: 'Live models of marketplace operations for simulation and planning.', menu: false },
  { href: '/digital-twin-platform', label: 'Digital twin platform', group: 'Platform', description: 'The simulation platform behind WMPC’s operational digital twins.', menu: false },
  { href: '/documents', label: 'Documents & assets', group: 'Platform', description: 'Secure document and digital asset management for marketplace teams.', menu: false },
  { href: '/edge', label: 'Edge & offline', group: 'Platform', description: 'Edge delivery and offline-capable experiences for low-connectivity markets.', menu: false },
  { href: '/enterprise-assets', label: 'Enterprise assets', group: 'Platform', description: 'Track, maintain and audit enterprise assets across the organisation.', menu: false },
  { href: '/erp', label: 'ERP integration', group: 'Platform', description: 'Connect WMPC commerce with ERP, finance and inventory systems.', menu: false },
  { href: '/esg', label: 'ESG intelligence', group: 'Platform', description: 'Sustainability, carbon and ESG reporting across marketplace operations.', menu: false },
  { href: '/experiments', label: 'Experimentation', group: 'Platform', description: 'Run controlled experiments and optimise marketplace experiences.', menu: false },
  { href: '/feature-management', label: 'Feature management', group: 'Platform', description: 'Safe feature rollouts, flags and platform configuration.', menu: false },
  { href: '/financial-crime', label: 'Financial crime', group: 'Platform', description: 'Fraud, AML and financial-crime prevention across WMPC payments.', menu: false },
  { href: '/financial-events', label: 'Financial events', group: 'Platform', description: 'The event backbone for payments, ledger and settlement activity.', menu: false },
  { href: '/finops', label: 'FinOps', group: 'Platform', description: 'Cloud cost intelligence, budgets and accountability across WMPC.', menu: false },
  { href: '/forms-builder', label: 'Forms builder', group: 'Platform', description: 'Build forms, approvals and data collection workflows without code.', menu: false },
  { href: '/i18n', label: 'Internationalisation', group: 'Platform', description: 'Languages, translations and locale management for global commerce.', menu: false },
  { href: '/iam', label: 'Identity & access', group: 'Platform', description: 'Enterprise identity, roles, permissions and access governance.', menu: false },
  { href: '/integration-gateway', label: 'Integration gateway', group: 'Platform', description: 'Governed APIs and integration connectivity for external systems.', menu: false },
  { href: '/knowledge-graph', label: 'Knowledge graph', group: 'Platform', description: 'Semantic relationships across products, vendors and marketplace data.', menu: false },
  { href: '/localization', label: 'Localisation', group: 'Platform', description: 'Local pricing, content and commerce experiences for every market.', menu: false },
  { href: '/master-data', label: 'Master data', group: 'Platform', description: 'Governed master records for products, vendors and marketplace entities.', menu: false },
  { href: '/maturity', label: 'Platform maturity', group: 'Platform', description: 'Capability maturity assessment and improvement planning for WMPC.', menu: false },
  { href: '/observability', label: 'Observability', group: 'Platform', description: 'Metrics, tracing and alerting for marketplace reliability.', menu: false },
  { href: '/omnichannel', label: 'Omnichannel', group: 'Platform', description: 'Unified commerce across web, mobile, social and partner channels.', menu: false },
  { href: '/payment-intent-engine', label: 'Payment engine', group: 'Platform', description: 'Multi-provider payment routing, billing and settlement infrastructure.', menu: false },
  { href: '/reliability', label: 'Reliability', group: 'Platform', description: 'Service-level objectives, incident response and resilience engineering.', menu: false },
  { href: '/reserved-standards', label: 'Future standards', group: 'Platform', description: 'Governance-gated emerging technology standards and reserved capabilities.', menu: false },
  { href: '/revenue-guardian', label: 'Revenue guardian', group: 'Platform', description: 'Revenue assurance, collections and leakage prevention across WMPC.', menu: false },
  { href: '/search-intelligence', label: 'Search intelligence', group: 'Platform', description: 'Search quality, relevance analytics and merchandising insight.', menu: false },
  { href: '/secrets', label: 'Secrets management', group: 'Platform', description: 'Secure key, certificate and secret lifecycle management.', menu: false },
  { href: '/simulation', label: 'Business simulation', group: 'Platform', description: 'Scenario modelling for pricing, growth and operational decisions.', menu: false },
  { href: '/supply-chain', label: 'Supply chain', group: 'Platform', description: 'Supplier, inventory and supply-chain planning across the marketplace.', menu: false },
  { href: '/tax', label: 'Tax intelligence', group: 'Platform', description: 'Tax calculation, reporting and compliance across jurisdictions.', menu: false },
  { href: '/tenants', label: 'Tenant management', group: 'Platform', description: 'SaaS tenants, workspaces and isolation for multi-tenant commerce.', menu: false },
  { href: '/vendor-settlements', label: 'Vendor settlements', group: 'Platform', description: 'Payout scheduling, settlement reconciliation and vendor finance controls.', menu: false },
  { href: '/commissions', label: 'Commissions', group: 'Platform', description: 'Commission calculation and payout governance across marketplace sales.', menu: false, authOnly: true },
  { href: '/vendor/fulfillment', label: 'Warehouse & fulfilment', group: 'Platform', description: 'Warehouse operations, stock and fulfilment management for vendors.', menu: false, authOnly: true },
  { href: '/vendor/delivery', label: 'Orders & delivery', group: 'Platform', description: 'Accept orders, book handovers, print labels and follow every shipment status for your store.', menu: false, authOnly: true },
  { href: '/vendor/products', label: 'Product catalogue tools', group: 'Platform', description: 'Create and manage every product type in your WMPC catalogue.', menu: false, authOnly: true },
  { href: '/vendor/promotions', label: 'Promotions engine', group: 'Platform', description: 'Build campaigns, discounts and promoted placements for your store.', menu: false, authOnly: true },
  { href: '/vendor/subscription-commerce', label: 'Subscription commerce', group: 'Platform', description: 'Run subscription boxes and recurring product programmes.', menu: false, authOnly: true },
  { href: '/vendor/success', label: 'Vendor success center', group: 'Platform', description: 'Guidance, performance insight and growth programmes for vendors.', menu: false, authOnly: true },
  { href: '/vendor/analytics', label: 'Vendor analytics', group: 'Platform', description: 'Sales, traffic and conversion analytics for your WMPC storefront.', menu: false, authOnly: true },
  { href: '/vendor/coupons', label: 'Coupons', group: 'Platform', description: 'Create and manage coupon codes for your storefront.', menu: false, authOnly: true },
  { href: '/vendor/flash-sales', label: 'Flash sales', group: 'Platform', description: 'Run time-limited flash sales and promotional campaigns.', menu: false, authOnly: true },
  { href: '/vendor/bulk-upload', label: 'Bulk product upload', group: 'Platform', description: 'Import large catalogues with CSV validation and error reporting.', menu: false, authOnly: true },
  { href: '/vendor/kitchen', label: 'Kitchen operations', group: 'Platform', description: 'Food-vendor kitchen workflow and order preparation tools.', menu: false, authOnly: true },
  { href: '/vendor/live', label: 'Live video studio', group: 'Platform', description: 'Broadcast live shopping sessions, feature products and interact with viewers in real time.', menu: false, authOnly: true },
  { href: '/vendor/onboarding', label: 'Vendor onboarding', group: 'Platform', description: 'Complete store setup, verification and payout onboarding.', menu: false, authOnly: true },

  // ── Help & Legal ───────────────────────────────────────────────────────
  { href: '/help', label: 'Help Center', group: 'Help & Legal', description: 'Searchable guides for shopping, selling, payments, delivery and account help.', menu: true, featured: true },
  { href: '/faq', label: 'FAQs', group: 'Help & Legal', description: 'Quick answers to the questions buyers and sellers ask most.', menu: true },
  { href: '/track-order', label: 'Track order', group: 'Help & Legal', description: 'Follow every order from payment to doorstep with live tracking.', menu: true, featured: true },
  { href: '/shipping', label: 'Shipping & delivery', group: 'Help & Legal', description: 'Delivery times, shipping partners, tracking and international delivery.', menu: true },
  { href: '/returns', label: 'Returns & refunds', group: 'Help & Legal', description: 'Return windows, refund timelines and the WMPC buyer-protection process.', menu: true },
  { href: '/customer-care', label: 'Customer care', group: 'Help & Legal', description: 'Talk to WMPC customer care or our AI support workforce around the clock.', menu: true },
  { href: '/support', label: 'Support requests', group: 'Help & Legal', description: 'Open a support ticket and follow its resolution in your account.', menu: true, authOnly: true },
  { href: '/terms', label: 'Terms of service', group: 'Help & Legal', description: 'The terms that govern buying, selling and using WMPC.', menu: true },
  { href: '/privacy', label: 'Privacy policy', group: 'Help & Legal', description: 'How WMPC collects, uses and protects your personal information.', menu: true },
  { href: '/policies', label: 'Marketplace policies', group: 'Help & Legal', description: 'Listing standards, buyer protection, prohibited items and enforcement.', menu: true },
  { href: '/consent-center', label: 'Consent center', group: 'Help & Legal', description: 'Manage cookies, marketing preferences and privacy consents.', menu: true },
  { href: '/security', label: 'Security', group: 'Help & Legal', description: 'How WMPC secures accounts, payments and marketplace data.', menu: true },

  // ── My Account (signed-in only) ────────────────────────────────────────
  { href: '/dashboard/digital-services', label: 'Digital services workspace', group: 'My Account', description: 'The signed-in catalogue of planned digital services — airtime, data, bills, identity checks and messaging — with each entry marked unavailable until its provider and workflow are verified.', menu: false, authOnly: true },
  { href: '/dashboard/sms', label: 'SMS workspace', group: 'My Account', description: 'The WMPC Bulk SMS workspace: sending account, sender IDs, campaigns, delivery reports and wallet charges.', menu: false, authOnly: true },
  { href: '/dashboard/digital-services/usage', label: 'Digital services usage', group: 'My Account', description: 'Usage and transaction history for the digital services on your account.', menu: false, authOnly: true },
  { href: '/dashboard', label: 'Dashboard', group: 'My Account', description: 'Your WMPC overview: orders, wallet activity, saved items and recommendations.', menu: true, authOnly: true },
  { href: '/dashboard/barcode-studio', label: 'Barcode Studio', group: 'My Account', description: 'Barcode, QR and label tools: generators, a label designer, shipping labels from real orders, bulk generation, saved templates and history.', menu: true, authOnly: true },
  { href: '/wallet', label: 'My wallet', group: 'My Account', description: 'Your private WMPC wallet balance, top-ups and transaction history.', menu: true, authOnly: true },
  { href: '/orders', label: 'My orders', group: 'My Account', description: 'Track current orders, review past purchases and manage returns.', menu: true, authOnly: true },
  { href: '/library/licenses', label: 'My Licenses', group: 'My Account', description: 'View software licenses, installations, updates and product support.', menu: true, authOnly: true },
  { href: '/cart', label: 'Shopping cart', group: 'Shop', description: 'Review items saved on this device before secure checkout.', menu: true },
  { href: '/wishlist', label: 'Wishlist', group: 'My Account', description: 'Saved products, price-drop alerts and seasonal wish lists.', menu: true, authOnly: true },
  { href: '/messages', label: 'Messages', group: 'My Account', description: 'Chat securely with vendors, creators and WMPC support.', menu: true, authOnly: true },
  { href: '/notification-center', label: 'Notifications', group: 'My Account', description: 'Order updates, deal alerts and account notifications in one feed.', menu: true, authOnly: true },
  { href: '/profile', label: 'Profile & settings', group: 'My Account', description: 'Manage your personal details, addresses, security and preferences.', menu: true, authOnly: true },
  { href: '/account/link-telegram', label: 'Link Telegram', group: 'My Account', description: 'Connect your WMPC account to the Telegram shopping assistant.', menu: true, authOnly: true },
  { href: '/account/external-gift-cards', label: 'My gift cards', group: 'My Account', description: 'View and manage gift cards purchased from external brands.', menu: true, authOnly: true },

  // ── Additional public pages ────────────────────────────────────────────
  { href: '/governance-charter', label: 'Governance charter', group: 'Company', description: 'How WMPC governs marketplace decisions, policies and platform change.', menu: true },
  { href: '/governance-repository', label: 'Governance repository', group: 'Company', description: 'The published record of marketplace policies, decisions and standards.', menu: true },
  { href: '/low-code', label: 'Low-code builder', group: 'Platform', description: 'Build forms, approvals and marketplace workflows without custom code.', menu: false },
];

/** Menu groups (only pages flagged `menu`), in display order. */
export function menuGroups(): Array<{ title: PageGroup; pages: SitePage[] }> {
  return PAGE_GROUPS.map((title) => ({
    title,
    pages: SITE_PAGES.filter((page) => page.group === title && page.menu !== false),
  })).filter((group) => group.pages.length > 0);
}

/** All visible groups, including directory-only pages. Guests are the safe default. */
export function directoryGroups(isAuthenticated = false): Array<{ title: PageGroup; pages: SitePage[] }> {
  return PAGE_GROUPS.map((title) => ({
    title,
    pages: SITE_PAGES.filter((page) => page.group === title && (isAuthenticated || !page.authOnly)),
  })).filter((group) => group.pages.length > 0);
}

const PAGE_BY_HREF = new Map(SITE_PAGES.map((page) => [page.href, page]));
const PAGE_BY_ROUTE = new Map(SITE_PAGES.map((page) => [page.href.replace(/\/+$/, '') || '/', page]));

export function getPage(href: string): SitePage | undefined {
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return PAGE_BY_ROUTE.get(clean) ?? PAGE_BY_HREF.get(clean);
}

/** A safe, human title for any route (catalog first, readable fallback). */
export function pageTitle(href: string): string {
  const page = getPage(href);
  if (page) return page.label;
  const segment = href.split('?')[0].split('/').filter(Boolean).pop() ?? 'WMPC';
  return segment
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function pageDescription(href: string): string {
  return (
    getPage(href)?.description ??
    'Explore Windels Marketplace Community — a global, professional e-commerce marketplace with verified vendors, secure payments and tracked delivery.'
  );
}

/** Next.js Metadata generated from the catalog (canonical + Open Graph). */
export function pageMetadata(href: string, overrides: Partial<Metadata> = {}): Metadata {
  const title = pageTitle(href);
  const description = pageDescription(href);
  return {
    title,
    description,
    alternates: { canonical: href },
    openGraph: {
      title: `${title} · Windels Marketplace Community`,
      description,
      type: 'website',
      locale: 'en_US',
      siteName: 'Windels Marketplace Community',
      url: href,
    },
    twitter: { card: 'summary_large_image', title, description },
    ...overrides,
  };
}

/** Routes that require a signed-in visitor. Wallet is included — always. */
export const AUTH_ONLY_HREFS = new Set(
  SITE_PAGES.filter((page) => page.authOnly).map((page) => page.href),
);

export function isAuthOnlyHref(href: string): boolean {
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (AUTH_ONLY_HREFS.has(clean)) return true;
  // Any nested page under an account-only section stays account-only.
  return [...AUTH_ONLY_HREFS].some((only) => clean.startsWith(`${only}/`));
}

/** Public, indexable routes for sitemap.xml / robots.txt / SEO checks. */
export const PUBLIC_SITE_ROUTES = SITE_PAGES.filter((page) => !page.authOnly).map((page) => page.href);
