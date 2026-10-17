/** Public, indexable WMPC routes. Private/auth/admin routes are intentionally excluded. */
export const PUBLIC_ROUTES = [
  '/', '/accessibility', '/affiliate', '/agent-marketplace', '/ai-agent', '/animal-livestock', '/app-store',
  '/b2b', '/blog', '/bookings', '/certifications', '/community-platform', '/creator', '/customer-care',
  '/delivery', '/developer', '/digital-identity', '/documentation', '/events', '/external-gift-card-payments', '/forum',
  '/gift-cards', '/gift-cards/external', '/government', '/identity-verification', '/installments', '/integration-marketplace',
  '/learning', '/learning-kb', '/library', '/live', '/marketplaces', '/partners', '/products', '/recommendations',
  '/reserved-standards', '/search', '/services', '/services/flights', '/services/voice', '/smm', '/store', '/subscriptions',
  '/telegram-mini-app', '/theme-studio', '/trust-reputation',
  // Global professional marketplace pages (menu + footer registry: lib/navigation.ts)
  '/about', '/categories', '/contact', '/deals', '/faq', '/help', '/policies', '/privacy',
  '/sell', '/shipping', '/terms', '/track-order',
] as const;
