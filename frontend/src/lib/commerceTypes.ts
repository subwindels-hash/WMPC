export const PRODUCT_TYPES = [
  { value: 'PHYSICAL', label: 'Physical Product', icon: '📦', desc: 'Inventory, SKU, warehouse, shipping, returns, taxes, barcodes' },
  { value: 'DIGITAL', label: 'Digital Product', icon: '💾', desc: 'Secure file hosting, auto delivery, download limits, license keys' },
  { value: 'EVENT_TICKET', label: 'Event Ticket / Masterclass', icon: '🎟️', desc: 'QR tickets, seat map, venue 360° preview, check-in, waitlist, Zoom/Meet' },
  { value: 'SUBSCRIPTION', label: 'Subscription', icon: '🔁', desc: 'Monthly/quarterly/annual, auto-renewal, trials, upgrade/downgrade' },
  { value: 'SERVICE', label: 'Professional Service', icon: '🛠️', desc: 'One-time payment, consultation booking, intake forms, file uploads, milestones' },
  { value: 'COURSE', label: 'Hosted Course', icon: '🎓', desc: 'Chapters, lessons, video/audio, quizzes, assignments, certificates, AI tutor' },
  { value: 'BOOKING', label: 'Appointment Booking', icon: '📅', desc: 'Calendar integration, time slots, buffer, timezone, reschedule, reminders' },
  { value: 'BUNDLE', label: 'Product Bundle', icon: '🎁', desc: 'Bundle builder, package pricing, tiered bundles, cross-sell/upsell' },
  { value: 'MEMBERSHIP', label: 'Membership', icon: '👑', desc: 'Tiers, recurring billing, exclusive content, member-only posts, live events, directory' },
  { value: 'STREAM', label: 'Streaming', icon: '📺', desc: 'Video/audio/live streaming, replay, DRM, adaptive, playback tracking' },
  { value: 'INSTALLMENT', label: 'Flexible Payment (Installment)', icon: '💳', desc: 'Custom deposits, installment schedules, reminders, early payoff' },
  { value: 'COMMUNITY', label: 'Community', icon: '👥', desc: 'Paid access, discussions, live chat, roles, moderation, AI moderation' },
  { value: 'ANIMAL', label: 'Animal & Livestock', icon: '🐄', desc: 'Livestock, poultry, fish/aquaculture, goats, sheep, cattle and permitted farm animals with health docs and pickup/transport fulfillment' },
] as const;

export type ProductType = typeof PRODUCT_TYPES[number]['value'];

export const PRODUCT_STATUS_FLOW: Record<string, string[]> = {
  DRAFT: ['PENDING_REVIEW', 'ARCHIVED'],
  PENDING_REVIEW: ['APPROVED', 'REJECTED', 'DRAFT'],
  APPROVED: ['PUBLISHED', 'REJECTED', 'ARCHIVED'],
  PUBLISHED: ['FEATURED', 'ARCHIVED', 'ACTIVE', 'INACTIVE'],
  ACTIVE: ['PUBLISHED', 'FEATURED', 'ARCHIVED', 'INACTIVE'],
  FEATURED: ['PUBLISHED', 'ACTIVE', 'ARCHIVED'],
  REJECTED: ['DRAFT', 'PENDING_REVIEW'],
  INACTIVE: ['DRAFT', 'PENDING_REVIEW', 'ACTIVE', 'PUBLISHED'],
  ARCHIVED: ['DRAFT'],
};
