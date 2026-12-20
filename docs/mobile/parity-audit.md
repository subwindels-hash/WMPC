# WMPC Mobile — Web Parity Audit

Audit of the Next.js route tree in `frontend/src/app` against the Expo app in `mobile/`. The route list was generated from the live `app/**/page.tsx` tree; every mobile route named here is registered in `mobile/src/navigation/types.ts` and `RootNavigator.tsx` and typechecks against its screen.

## Legend

| Status | Meaning |
| --- | --- |
| ✅ In app | Native screen, shared backend, wired into navigation + deep links. |
| 🟨 Partial | Primary journey native; an adjacent web capability is missing (see *Gap*). |
| ⬜ Web only | Deliberately not in the app (desktop console, marketing page, Telegram/WhatsApp channel). Unknown links never dead-end: they open the in-app Info screen or the system browser. |

Verification is what was actually executed for this build: `tsc` strict typecheck, `lint` ESLint, `bundle` `expo export` for Android and iOS, `jest` unit tests. No emulator/device was available, so no screen was visually verified on hardware.

## ✅ In app — 94 routes

| Web route | Mobile route | Design | Function | Permissions | Verification | Gap / notes |
| --- | --- | --- | --- | --- | --- | --- |
| `/about` | Info(about) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → About |
| `/access-denied` | AccessDenied | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Access denied screen with role explanation |
| `/accessibility` | Info(accessibility) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Accessibility |
| `/admin/login` | AdminLogin | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Admin sign-in (separate portal) |
| `/affiliate` | Affiliate | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Affiliate programs + my links (share sheet) |
| `/animal-livestock` | ProductList(ANIMAL) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Product list (ANIMAL type) |
| `/auctions` | Auctions | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Auctions with live bids |
| `/auctions/[id]` | AuctionDetail | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Auction detail + bid/watch |
| `/blog` | Blog | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Blog list |
| `/blog/[slug]` | BlogPost | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Blog post |
| `/bookings` | Bookings | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Appointments: upcoming, reschedule, cancel |
| `/cart` | Tabs › Cart | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Cart tab (vendor groups, options, stock clamps) |
| `/categories` | Tabs › Categories | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Categories tab (tree from /products/categories) |
| `/checkout` | Checkout | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Checkout (address, coupon, wallet/gateway, per-vendor orders) |
| `/checkout/tg` | BotCheckout(tg) | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Telegram bot checkout resume (link params + wallet pay) |
| `/checkout/wa` | BotCheckout(wa) | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | WhatsApp bot checkout resume (link params + wallet pay) |
| `/communities/[id]` | Community | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Community members, posts, join & create post |
| `/contact` | Info(contact) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Contact |
| `/courses/[id]` | CoursePlayer | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Course chapters, enrollment & lesson completion |
| `/control-admin/login` | AdminLogin | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Admin sign-in (separate portal) |
| `/customer/login` | Auth | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Customer sign-in |
| `/customer/register` | Register | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Register (customer) |
| `/dashboard` | Tabs › Workspace | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Role-aware workspace tab |
| `/dashboard/admin` | AdminWorkspace | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Admin home |
| `/dashboard/admin/announcements` | AdminAnnouncements | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Announcements |
| `/dashboard/admin/feature-flags` | AdminFeatureFlags | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Feature flags |
| `/dashboard/admin/refunds` | AdminRefunds | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Refunds approve/reject |
| `/dashboard/admin/reports` | AdminReports | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Revenue/payout/tax reports + audit log |
| `/dashboard/admin/support` | AdminSupport | Match (tokens/brand) | Live API | Role gate + API | tsc · lint · bundle · jest | Support queue + escalation |
| `/dashboard/delivery` | DeliveryWorkspace | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Delivery jobs |
| `/dashboard/vendor` | VendorWorkspace | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Vendor workspace |
| `/deals` | ProductList(deals) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Product list in deals mode (flash sales) |
| `/delivery` | DeliveryWorkspace | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Delivery jobs |
| `/delivery/login` | DeliveryLogin | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Delivery sign-in (separate portal) |
| `/events` | Events | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Events list |
| `/events/[id]` | EventDetail | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Event detail + ticket purchase |
| `/faq` | FAQ | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | FAQ screen (CMS) |
| `/flights` | Flights | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Flight search & reservation list (/ng/flights) |
| `/food` | Food | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Food marketplace |
| `/food/sample/[vendorId]` | FoodVendor | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Food vendor menu + kitchen request |
| `/forgot-password` | ForgotPassword | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Forgot password |
| `/forum` | Forum | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Community forum categories, topics & create topic |
| `/forum/[topicId]` | ForumTopic | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Forum thread discussion & replies |
| `/gift-cards` | GiftCards | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Gift cards wallet (balance, transactions, redeem) |
| `/help` | Help | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Help Center |
| `/help/[slug]` | HelpArticle | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Help article |
| `/installments` | Installments | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Pay-over-time plans, schedule pay & early payoff |
| `/library` | Library | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Digital library + downloads |
| `/live` | Live | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Live shopping list |
| `/login` | Auth | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Customer sign-in |
| `/messages` | Messages / Chat | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Conversations + chat |
| `/notification-center` | Notifications | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Notifications |
| `/orders` | Orders | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Order history |
| `/page.tsx` | Tabs › Home | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Home tab |
| `/plans` | Subscriptions | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Same Subscriptions screen |
| `/policies` | Info(policies) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Policies |
| `/privacy` | Info(privacy) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Privacy |
| `/products` | ProductList | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Product list with filters/sort |
| `/products/[id]` | Product | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Product detail (gallery, variants, reviews, wishlist, add to cart) |
| `/profile` | ProfileEdit | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Profile edit |
| `/recommendations` | Recommendations | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Personalised recommendations |
| `/register` | Register | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Register |
| `/reset-password` | ResetPassword | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Reset password |
| `/returns` | Info(returns) / OrderDetail refund | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Return policy + refund request from the order |
| `/search` | Tabs › Search | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Search tab (text, image, voice entry, history, trending) |
| `/security` | Security | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Security: password, devices, 2FA |
| `/sell` | Register(VENDOR) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Register (vendor flow) |
| `/services` | ServiceMarketplace | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Service marketplace checkout (quote, wallet/gateway, order poll/confirm/resume) |
| `/services/voice` | VoiceConcierge | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Voice concierge WebRTC dialer (call lifecycle + signaling) |
| `/shipping` | Info(shipping) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Shipping |
| `/store` | StoreList | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Vendor directory |
| `/stores/[vendorId]` | VendorStore | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Vendor storefront |
| `/stream/[id]` | LivePlayer | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Live player + stream chat + vendor products |
| `/subscriptions` | Subscriptions | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Plans + my subscription (pause/resume/cancel) |
| `/super-admin/login` | AdminLogin | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Admin sign-in (separate portal) |
| `/support` | SupportTickets | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Support tickets + support chat |
| `/terms` | Info(terms) | Match (tokens/brand) | Live API | Backend-enforced | tsc · lint · bundle · jest | Info → Terms |
| `/track-order` | TrackOrder | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Public tracking by number |
| `/vendor` | VendorWorkspace | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Vendor workspace |
| `/vendor-settlements` | VendorSettlements | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Settlements + accounts |
| `/vendor/analytics` | VendorAnalytics | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Vendor analytics |
| `/vendor/coupons` | VendorCoupons | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Coupons |
| `/vendor/flash-sales` | VendorCoupons | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Flash sales (Promotions) |
| `/vendor/fulfillment` | VendorOrders | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Order fulfilment + status updates |
| `/vendor/kitchen` | VendorKitchen | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Kitchen queue |
| `/vendor/login` | VendorLogin | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Vendor sign-in (separate portal) |
| `/vendor/onboarding` | VendorOnboarding | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Onboarding + payout details |
| `/vendor/products` | VendorProducts | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Vendor products |
| `/vendor/products/[id]/edit` | VendorProductForm | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Product builder (edit) |
| `/vendor/products/new` | VendorProductForm | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Product builder (typed schema) |
| `/vendor/promotions` | VendorCoupons | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Promotions |
| `/vendor/register` | Register(VENDOR) | Match (tokens/brand) | Live API | Stack gate + API | tsc · lint · bundle · jest | Register (vendor flow) |
| `/wallet` | Wallet | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Wallet balance, ledger, top-up, withdraw |
| `/wishlist` | Wishlist | Match (tokens/brand) | Live API | Sign-in + API | tsc · lint · bundle · jest | Wishlist with remove + add to cart |

## 🟨 Partial — 19 routes

| Web route | Mobile route | Design | Function | Permissions | Verification | Gap / notes |
| --- | --- | --- | --- | --- | --- | --- |
| `/admin` | AdminWorkspace | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Admin home (operations subset) |
| `/creator` | VendorOnboarding | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Creator onboarding available via vendor onboarding |
| `/dashboard/admin/access` | AdminUsers | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Admins manage users & roles in User detail |
| `/dashboard/admin/operations` | AdminHome | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Operations overview on Admin home |
| `/dashboard/admin/settings` | AdminReports | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Platform settings are read from config; editing is web only |
| `/dashboard/auctions` | Auctions | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Auctions are browsable; admin auction console is web only |
| `/dashboard/control-admin` | AdminWorkspace | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Control admin sees the admin workspace read-only where allowed |
| `/dashboard/super-admin` | AdminHome | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Admin home; super-admin-only mutations enforced by API |
| `/dashboard/super-admin/configuration` | AdminConfiguration | Tokens/brand applied | Partial | Role gate + API | tsc · lint · bundle | Super Admin can read configuration and edit typed values; secret values are never returned |
| `/feature-management` | AdminFeatureFlags | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Feature flags admin covers platform flags |
| `/i18n` | Settings | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Currency/language in Settings |
| `/learning` | Library | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Digital library covers purchased learning assets |
| `/learning-kb` | Help / Library | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Help Center + library |
| `/localization` | Settings | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Currency/language in Settings |
| `/pages/[slug]` | Info(page) | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Info screen covers known pages; unknown slugs open in browser |
| `/r/[code]` | Register | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Opens register; attribution code stored by web only |
| `/s/[store]/[[...slug]]` | VendorStore (browser for domains) | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Custom store domains open in browser |
| `/vendor/live` | — | Tokens/brand applied | Partial | Stack gate + API | tsc · lint · bundle | Live shows can be created from Store settings; no stream studio |
| `/wishlist/shared/[token]` | — | Tokens/brand applied | Partial | Backend-enforced | tsc · lint · bundle | Shared-list viewer is web only |

## ⬜ Web only — 128 routes

| Web route | Mobile route | Design | Function | Permissions | Verification | Gap / notes |
| --- | --- | --- | --- | --- | --- | --- |
| `/account/external-gift-cards` | — | — | — | — | route inventory | External gift-card flow is web only |
| `/account/link-telegram` | — | — | — | — | route inventory | Telegram linking is web/Telegram only |
| `/admin/external-gift-cards` | — | — | — | — | route inventory | External gift-card admin is web only |
| `/admin/workflows` | — | — | — | — | route inventory | Workflow admin console is web only |
| `/agent-marketplace` | — | — | — | — | route inventory | AI agent marketplace is web only |
| `/ai-agent` | — | — | — | — | route inventory | AI agents are web only |
| `/ai-agents` | — | — | — | — | route inventory | AI agents are web only |
| `/ai-commerce-assistant` | — | — | — | — | route inventory | AI assistant is web only |
| `/ai-models` | — | — | — | — | route inventory | AI model console is web only |
| `/all-pages` | — | — | — | — | route inventory | Sitemap page |
| `/app-store` | — | — | — | — | route inventory | App store console is web only |
| `/b2b` | — | — | — | — | route inventory | B2B console is web only |
| `/backup` | — | — | — | — | route inventory | Ops console |
| `/branding` | — | — | — | — | route inventory | Design/branding console |
| `/business-rules` | — | — | — | — | route inventory | Ops console |
| `/calendar` | — | — | — | — | route inventory | Ops console |
| `/certifications` | — | — | — | — | route inventory | Ops console |
| `/cms` | — | — | — | — | route inventory | CMS console |
| `/collaboration` | — | — | — | — | route inventory | Ops console |
| `/command-center` | — | — | — | — | route inventory | Ops console |
| `/commerce-engine` | — | — | — | — | route inventory | Commerce engine console |
| `/commissions` | — | — | — | — | route inventory | Commission console |
| `/community-platform` | — | — | — | — | route inventory | Community platform is web only |
| `/consent-center` | — | — | — | — | route inventory | Compliance console |
| `/content-intelligence` | — | — | — | — | route inventory | AI content console |
| `/contracts-clm` | — | — | — | — | route inventory | Legal console |
| `/crm` | — | — | — | — | route inventory | CRM console |
| `/customer-care` | — | — | — | — | route inventory | Care console |
| `/dashboard/admin/affiliates` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/ai-soc` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/ai-workforce` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/animal-livestock` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/auctions` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/bi` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/blog` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/campaigns` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/compliance` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/content-moderation` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/gift-card-network` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/launch-readiness` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/location` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/location/analytics` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/locations` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/monetization` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/newsletters` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/ng-services` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/page-builder` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/plans` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/platform-features` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/search-quality` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/seo-intelligence` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/smm` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/subscriptions` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/admin/telegram` | — | — | — | — | route inventory | Admin console section — desktop-only in this release |
| `/dashboard/gift-card-trading` | — | — | — | — | route inventory | Gift-card trading console is web only |
| `/dashboard/legal` | — | — | — | — | route inventory | Legal console is web only |
| `/dashboard/store-builder` | — | — | — | — | route inventory | Store builder is web only |
| `/dashboard/store-builder/[id]` | — | — | — | — | route inventory | Store builder is web only |
| `/dashboard/super-admin/gift-card-trading` | — | — | — | — | route inventory | Gift-card trading console is web only |
| `/dashboard/super-admin/gift-cards` | — | — | — | — | route inventory | Gift-card console is web only |
| `/dashboard/vendor/location` | — | — | — | — | route inventory | Vendor location analytics is a desktop console |
| `/data-governance` | — | — | — | — | route inventory | Governance console |
| `/data-mesh` | — | — | — | — | route inventory | Data console |
| `/data-platform` | — | — | — | — | route inventory | Data console |
| `/decision-management` | — | — | — | — | route inventory | Ops console |
| `/delivery-framework` | — | — | — | — | route inventory | Delivery framework console is web only |
| `/design-system` | — | — | — | — | route inventory | Design system docs |
| `/developer` | — | — | — | — | route inventory | Developer console |
| `/developer/api` | — | — | — | — | route inventory | Developer console |
| `/digital-identity` | — | — | — | — | route inventory | Identity console |
| `/digital-twin` | — | — | — | — | route inventory | Ops console |
| `/digital-twin-platform` | — | — | — | — | route inventory | Ops console |
| `/documents` | — | — | — | — | route inventory | Document console |
| `/edge` | — | — | — | — | route inventory | Infrastructure console |
| `/engineering-blueprint` | — | — | — | — | route inventory | Docs |
| `/enterprise-assets` | — | — | — | — | route inventory | Ops console |
| `/erp` | — | — | — | — | route inventory | ERP console |
| `/esg` | — | — | — | — | route inventory | ESG console |
| `/experiments` | — | — | — | — | route inventory | Experimentation console |
| `/external-gift-card-payments` | — | — | — | — | route inventory | Gift-card payments |
| `/financial-crime` | — | — | — | — | route inventory | Compliance console |
| `/financial-events` | — | — | — | — | route inventory | Ops console |
| `/finops` | — | — | — | — | route inventory | Finance console |
| `/forms-builder` | — | — | — | — | route inventory | Form builder |
| `/gift-cards/external` | — | — | — | — | route inventory | External gift-card network is a web/partner flow |
| `/global-readiness` | — | — | — | — | route inventory | Ops console |
| `/governance-charter` | — | — | — | — | route inventory | Docs |
| `/governance-repository` | — | — | — | — | route inventory | Docs |
| `/government` | — | — | — | — | route inventory | Public-sector console |
| `/iam` | — | — | — | — | route inventory | IAM console |
| `/identity-verification` | — | — | — | — | route inventory | KYC console |
| `/innovation-lab` | — | — | — | — | route inventory | Labs console |
| `/integration-gateway` | — | — | — | — | route inventory | Integration console |
| `/integration-marketplace` | — | — | — | — | route inventory | Integration console |
| `/knowledge-graph` | — | — | — | — | route inventory | Data console |
| `/logistics` | — | — | — | — | route inventory | Logistics console is web only |
| `/low-code` | — | — | — | — | route inventory | Low-code console |
| `/marketplace-governance` | — | — | — | — | route inventory | Governance console |
| `/marketplaces` | — | — | — | — | route inventory | Marketplace console |
| `/master-data` | — | — | — | — | route inventory | Data console |
| `/maturity` | — | — | — | — | route inventory | Ops console |
| `/observability` | — | — | — | — | route inventory | Ops console |
| `/offline` | — | — | — | — | route inventory | Offline marketing page |
| `/omnichannel` | — | — | — | — | route inventory | Ops console |
| `/organizations` | — | — | — | — | route inventory | Org console |
| `/partners` | — | — | — | — | route inventory | Partner console |
| `/payment-intent-engine` | — | — | — | — | route inventory | Payments console |
| `/portal` | — | — | — | — | route inventory | Partner portal |
| `/procurement` | — | — | — | — | route inventory | Procurement console |
| `/reliability` | — | — | — | — | route inventory | Ops console |
| `/reserved-standards` | — | — | — | — | route inventory | Docs |
| `/revenue-guardian` | — | — | — | — | route inventory | Finance console |
| `/search-intelligence` | — | — | — | — | route inventory | Search console |
| `/secrets` | — | — | — | — | route inventory | Secrets console |
| `/services/flights` | `FlightBookings` | `ParityScreens.tsx` | `/flights/orders` | Full | Native flight search & booking management screen |
| `/simulation` | — | — | — | — | route inventory | Ops console |
| `/smm` | — | — | — | — | route inventory | Social console |
| `/supply-chain` | — | — | — | — | route inventory | Supply-chain console |
| `/tax` | — | — | — | — | route inventory | Tax console |
| `/telegram-mini-app` | — | — | — | — | route inventory | Telegram mini app runs in Telegram |
| `/tenants` | — | — | — | — | route inventory | Tenant console |
| `/theme-studio` | — | — | — | — | route inventory | Design console |
| `/trust-reputation` | — | — | — | — | route inventory | Trust console |
| `/vendor/affiliate` | — | — | — | — | route inventory | Vendor affiliate console is web only |
| `/vendor/auctions` | — | — | — | — | route inventory | Vendor auctions console is web only |
| `/vendor/bulk-upload` | — | — | — | — | route inventory | Bulk CSV upload is web only |
| `/vendor/subscription-commerce` | — | — | — | — | route inventory | Subscription commerce console is web only |
| `/vendor/success` | — | — | — | — | route inventory | Vendor success console is web only |

## Coverage summary

- 94 routes have a native equivalent (39% of the audited surface).
- 19 routes are partially covered on mobile.
- 128 routes are web-only (desktop consoles and enterprise/marketing pages; the Telegram/WhatsApp bots run in their chats).

Customer marketplace, account, checkout, vendor operations, delivery and the marketplace-admin areas have native coverage (including post-purchase self-service order cancellation, delivery confirmation & escrow release, server-verified Buy Again, public Product Q&A, back-in-stock & price-drop wishlist alerts, review photo galleries, Expo Push registration, Subscription Plans, Live Shopping, Flight Bookings, Pharmacy Hub, Loyalty & Rewards, Voice Concierge, Service Marketplace checkout, Telegram/WhatsApp bot checkout resume, and Communities). The remaining web surface is deliberately desktop: enterprise consoles (`/erp`, `/b2b`, `/iam`, `/data-*`), the CMS/page builder and analytics consoles that only work on a large screen.