/** Public, indexable WMPC routes. Private/auth/admin routes are intentionally excluded. */
export const PUBLIC_ROUTES = [
  '/', '/about', '/accessibility', '/affiliate', '/agent-marketplace', '/ai-agent', '/animal-livestock', '/app-store',
  '/b2b', '/blog', '/bookings', '/certifications', '/community-platform', '/contact', '/creator', '/customer-care',
  '/delivery', '/developer', '/digital-identity', '/documentation', '/events', '/external-gift-card-payments', '/forum',
  '/gift-cards', '/gift-cards/external', '/government', '/identity-verification', '/installments', '/integration-marketplace',
  '/learning', '/learning-kb', '/library', '/live', '/marketplaces', '/partners', '/products', '/recommendations',
  '/reserved-standards', '/search', '/stores', '/services', '/services/flights', '/services/voice', '/smm', '/store', '/subscriptions',
  '/telegram-mini-app', '/theme-studio', '/trust-reputation',
] as const;
