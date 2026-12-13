/** Reviewed PUBLIC publication policy, not another route registry.
 * Paths/methods/auth come from the existing generated OpenAPI inventory.
 * Request validation comes from the actual controller Zod declarations.
 * Responses are explicitly PARTIAL source-reviewed wire projections, not
 * fabricated exhaustive schemas. Source hashes are pinned separately.
 */
const string = { type: 'string' };
const integer = { type: 'integer' };
const object = (properties = {}, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: true });
const list = (items) => ({ type: 'array', items });
const timestamp = { type: 'string', format: 'date-time' };
const nullableTimestamp = { anyOf: [timestamp, { type: 'null' }] };
const ledger = object({ id: integer, type: string, category: string, amount: string, balance_before: string, balance_after: string, status: string, created_at: timestamp });
const shipment = object({ id: integer, order_id: integer, status: string, tracking_number: string });
const access = object({ id: integer, digital_product_id: integer, downloads_used: integer, expires_at: nullableTimestamp, revoked: { type: 'boolean' } });
const appointment = object({ id: integer, product_id: integer, slot_start: timestamp, slot_end: timestamp, timezone: string, status: string });
const ticket = object({ id: integer, event_id: integer, ticket_id: integer, quantity: integer, unit_price: string, total_amount: string, status: string });
const product = object({ id: integer, name: string, price: string });
const order = object({ id: integer, order_number: string, status: string });
const profile = object({ id: integer, email: { type: 'string', format: 'email' }, firstName: string, lastName: string, roleName: string });
const pair = object({ accessToken: string, refreshToken: string });
const login = object({ accessToken: string, refreshToken: string, user: profile });
const userExample = { id: 101, email: 'developer@example.invalid', firstName: 'Example', lastName: 'Developer', roleName: 'CUSTOMER' };
const tokenExample = { accessToken: '<access-token>', refreshToken: '<refresh-token>' };
const pagination = { page: 1, limit: 20, total: 0, totalPages: 0 };
const authLimit = 'Also limited to 20 authentication attempts per 15 minutes per email/IP combination. Read the response headers for remaining quota.';

export const PUBLIC_OPERATIONS = [
  { id: 'auth_login', group: 'Authentication', title: 'Sign in', controller: 'auth', schema: 'loginSchema', body: true,
    description: 'Authenticate an existing account. Some deployments require the interactive sign-in flow. If specifying a portal, use the same portal through both steps. A two-factor-enabled account returns twoFactorRequired and twoFactorUserId instead of tokens; complete the two-factor endpoint before calling protected operations.',
    request: { email: 'developer@example.invalid', password: '<your-password>' },
    data: { oneOf: [login, object({ twoFactorRequired: { const: true }, twoFactorUserId: integer, user: profile })] },
    example: { ...tokenExample, user: userExample }, limit: authLimit, errors: ['401', '403'] },
  { id: 'auth_loginWithTwoFactor', group: 'Authentication', title: 'Complete two-factor sign-in', controller: 'auth', schema: '@loginWithTwoFactor', body: true,
    description: 'Use the user ID returned by sign-in and the account’s current authenticator code. No bearer token is required for this step. A valid code and active account are required.',
    request: { userId: 101, token: '000000' }, data: login, example: { ...tokenExample, user: userExample }, limit: authLimit, errors: ['401', '403', '404'] },
  { id: 'auth_refreshToken', group: 'Authentication', title: 'Rotate refresh tokens', controller: 'auth', schema: 'refreshTokenSchema', body: true,
    description: 'Exchange an unused, unrevoked refresh token for a new access/refresh pair. Store the new pair atomically; the old refresh token must not be reused. Serialize refresh attempts.',
    request: { refreshToken: '<refresh-token>' }, data: pair, example: tokenExample, errors: ['401'] },
  { id: 'auth_logout', group: 'Authentication', title: 'Sign out', controller: 'auth',
    description: 'Requires an access token. Supply refreshToken to revoke that refresh session, or omit it to revoke all refresh sessions belonging to the caller. Existing access tokens are not immediately blacklisted by this endpoint.',
    manualBody: object({ refreshToken: string }, []), request: { refreshToken: '<refresh-token>' }, data: object({ message: string }), example: { message: 'Logged out successfully' } },
  { id: 'user_getProfile', group: 'Accounts', title: 'Read your profile', controller: 'user',
    description: 'Returns the authenticated caller’s profile, not another user’s record. The schema describes stable selected fields; additional profile fields may be returned.', data: profile, example: userExample, errors: ['404'] },
  { id: 'user_updateProfile', group: 'Accounts', title: 'Update your profile', controller: 'user', schema: 'updateProfileSchema', body: true,
    description: 'Update only the editable fields on the authenticated caller’s profile. This endpoint does not change an email address, role or account privileges.',
    request: { firstName: 'Example', lastName: 'Developer' }, data: profile, example: userExample, errors: ['404'] },
  { id: 'product_listProducts', group: 'Products & vendors', title: 'Browse products', controller: 'product', schema: 'listSchema', paginated: true,
    description: 'Browse active listings. Filter by categoryId or vendorId to scope the catalogue. Tags are a comma-separated string. Vendor/store management is not part of this public reference.',
    queryExample: 'page=1&limit=20', data: list(product), example: [], pagination,
    notes: 'Defaults: page 1, limit 20; maximum limit 100. Prices are serialized decimal strings. Additional listing and vendor fields may be returned.' },
  { id: 'product_listCategories', group: 'Products & vendors', title: 'List active categories', controller: 'product',
    description: 'Returns active categories with active child categories. This collection is not paginated.',
    data: list(object({ id: integer, name: string, slug: string })), example: [{ id: 101, name: 'Example category', slug: 'example-category' }] },
  { id: 'product_getProduct', group: 'Products & vendors', title: 'Read a product', controller: 'product',
    description: 'Read a listing by numeric ID. Optional location IDs affect displayed region pricing; they do not change the authenticated identity or tenant.',
    manualQuery: object({ countryId: integer, stateId: integer, cityId: integer }, []),
    data: product, example: { id: 101, name: 'Example product', price: '12500' }, errors: ['404'] },
  { id: 'search_search', group: 'Search', title: 'Search the marketplace', controller: 'search', schema: 'searchSchema', paginated: true,
    description: 'Search listings with text, price, category, vendor, location and sorting filters. Authentication is optional; no token is needed for catalogue search. The service may record the search for analytics.',
    queryExample: 'q=basket&page=1&limit=20', data: list(product), example: [], pagination,
    notes: 'Defaults: page 1, limit 20; maximum limit 100. An optional searchTrackingToken may appear in meta; it is not an authentication credential.' },
  { id: 'order_listOrders', group: 'Orders', title: 'List accessible orders', controller: 'order', schema: 'listOrdersQuerySchema', paginated: true,
    description: 'Authenticated order history. Customers receive their purchases and vendors receive their sales. Results remain subject to server authorization and tenant context.',
    queryExample: 'page=1&limit=20', data: list(order), example: [], pagination, notes: 'Defaults: page 1, limit 20; maximum limit 100.' },
  { id: 'order_getOrder', group: 'Orders', title: 'Read an accessible order', controller: 'order',
    description: 'Requires a relationship to the order: buyer or seller; a delivery account must be assigned to its shipment. Unrelated users cannot retrieve another customer’s order. This reference does not grant administrative access.',
    data: order, example: { id: 101, order_number: 'EXAMPLE-ORDER', status: 'PENDING' }, errors: ['400', '403', '404'] },
  { id: 'wallet_getMyWallet', group: 'Wallet', title: 'Read your wallet', controller: 'wallet',
    description: 'Returns the caller’s own wallet. It can initialize the caller’s wallet if none exists; it does not transfer or fund money.',
    data: object({ id: integer, userId: integer, balance: string, pendingBalance: string, frozenBalance: string, availableBalance: { type: 'number' }, currency: string, isFrozen: { type: 'boolean' } }),
    example: { id: 101, userId: 101, balance: '0', pendingBalance: '0', frozenBalance: '0', availableBalance: 0, currency: 'NGN', isFrozen: false } },
  { id: 'wallet_getTransactions', group: 'Wallet', title: 'List your wallet transactions', controller: 'wallet', paginated: true,
    description: 'Read the authenticated caller’s wallet ledger. Category is an optional exact-value filter. This endpoint can initialize a missing wallet; it does not create a payment.',
    manualQuery: object({ page: { type: 'integer', default: 1 }, limit: { type: 'integer', default: 20 }, category: string }, []),
    queryExample: 'page=1&limit=20', data: list(ledger), example: [], pagination,
    notes: 'The controller parses page and limit as integers, defaulting to 1 and 20. Unlike product/search queries, it does not impose the shared 100-item cap. Use sensible positive values; invalid ranges can fail.' },
  { id: 'payment_listConfiguredGateways', group: 'Payments', title: 'List configured payment gateways', controller: 'payment',
    description: 'Returns names of currently configured gateways, not a promise that every gateway or payment method is available. No payment is created or verified.', data: list(string), example: [] },
  { id: 'shipment_getByOrder', group: 'Delivery', title: 'Find a shipment for your order', controller: 'shipment',
    description: 'Requires access to the order as its buyer or seller. Returns the shipment, or null when none is recorded. Unrelated callers receive an authorization error.',
    data: { anyOf: [shipment, { type: 'null' }] }, example: null, errors: ['403', '404'] },
  { id: 'creator_myLibrary', group: 'Digital products', title: 'Read your purchased library', controller: 'creator',
    description: 'Lists the caller’s non-revoked legacy digital access records. Managed licenses are separate; see My Licenses and the Licensing API v1 guide. Expiry and download restrictions still apply; a library entry does not imply unlimited downloads. This operation does not resolve or consume a download.',
    data: list(access), example: [] },
  { id: 'appointment_upcoming', group: 'Bookings', title: 'List your upcoming appointments', controller: 'appointment',
    description: 'Returns the caller’s future, non-cancelled customer appointments, ordered by start time. This is not the vendor’s schedule. No booking, cancellation or payment is performed by this read.', data: list(appointment), example: [] },
  { id: 'event_myTickets', group: 'Events', title: 'List your event tickets', controller: 'event', paginated: true,
    manualQuery: object({ page: { type: 'integer', default: 1 }, limit: { type: 'integer', default: 20 } }, []),
    queryExample: 'page=1&limit=20', pagination,
    notes: 'Defaults: page 1, limit 20. The shared service helper clamps page to at least 1 and limit to 1–100; it does not reject oversized limits with a Zod validation error.',
    description: 'Returns tickets associated with the authenticated caller. No ticket purchase is performed.', data: list(ticket), example: [] },
];
