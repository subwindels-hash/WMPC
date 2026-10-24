# Global mobile bottom navigation

Verified on 2026-10-24 in the running Next.js preview at mobile browser sizes.

## Implementation

- One persistent `MobileBottomNavigation` is mounted by `SiteChrome`, rather than by individual pages or homepage themes.
- The seven destinations are Home, Categories, Search, WMPC AI Assistant, Cart, Account/Profile, and Menu.
- The bar uses the existing route registry, authentication session, Redux cart, AI assistant, and cart drawer.
- It has 28px icons on phones (32px from `sm`), a white rounded-top surface, safe-area padding, and the WMPC orange active state. It is hidden from `lg` upward.
- Universal route inclusion is centralized in `showMobileBottomNavigation()`: public, authentication, role-workspace, embedded, and future routes all use the same bar.
- The mobile AI launcher is not duplicated because the assistant is already in the bar; the existing desktop launcher remains available.
- Admin, vendor, delivery, and other application shells retain their own navigation and shared header-cart behavior in addition to the global mobile bar.

## Actual browser screenshots

- [Homepage — 390×844](homepage-mobile.png)
- [Product detail — 390×844](product-mobile.png)
- [Cart with live item badge — 390×844](cart-mobile.png)
- [Authenticated account — 390×844](account-mobile.png)

## Browser verification

All three `e2e/mobile-bottom-navigation.spec.ts` browser tests have passing Chromium coverage. These tests exercise the real rendered Next.js application with the repository's deterministic E2E API fixtures; the responsive/application-shell test also passed in an isolated final rerun.

The interaction test verifies fixed positioning while scrolling, icon order and size, active styling, category/search navigation, AI/menu coordination, product add-to-cart, the live cart label and badge, cart navigation, and authenticated profile navigation.

### Direct-load route matrix

Exactly one visible global bar was asserted after direct navigation to each of these 23 URLs:

1. `/`
2. `/products`
3. `/products?productType=DIGITAL`
4. `/products?productType=BUNDLE`
5. `/products/101`
6. `/categories`
7. `/search?q=basket`
8. `/stores/701`
9. `/services`
10. `/services/101`
11. `/learning`
12. `/courses/101`
13. `/events`
14. `/events/101`
15. `/subscriptions`
16. `/bookings`
17. `/cart`
18. `/checkout`
19. `/orders`
20. `/wallet`
21. `/notification-center`
22. `/profile`
23. `/account/link-telegram`

### Responsive and shell checks

- All seven items fit without clipping at **320px** and **768px**.
- The interaction and screenshot flow ran at **390×844**.
- The bar is hidden at **1280px**, while the existing desktop AI launcher remains visible.
- Exactly one global bar is also rendered on `/admin/login`, `/vendor/login`, `/dashboard`, and `/telegram-mini-app`.
- Additional route-policy tests cover super-admin, control-admin, nested vendor/admin dashboards, delivery, portal, OAuth callback, and future unregistered routes.
- The existing MARKETPLACE and B2B mobile global-navigation journey tests also passed: **2/2 tests**.

## Automated checks

- Production build: passed.
- TypeScript: passed.
- Frontend ESLint: passed with zero errors (one unrelated pre-existing hook warning).
- Focused component/route-policy suites: **82/82 tests passed across 8 files**.

Run the browser spec from `frontend` with the standard configured browser:

```bash
npx playwright test e2e/mobile-bottom-navigation.spec.ts --project=mocked-chromium --workers=1
```
