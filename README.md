# WMPC Market — SHOP

**WMPC** (*Web Marketplace*) — a modern e-commerce marketplace storefront
built with **Next.js (App Router) + TypeScript + Tailwind CSS v4**.

A demo marketplace connecting shoppers with independent makers: browse a
curated catalog, search and filter, add to cart, and complete a mock checkout.

## Features

- 🏠 **Home** — hero with generated photography, category tiles, featured
  picks, best sellers, value props, and a newsletter signup
- 🛍️ **Catalog** (`/products`) — full-text search, category filters, and
  sorting (featured / price / rating), all synced to the URL
- 📦 **Product pages** (`/products/[slug]`) — vendor info, ratings, highlights,
  quantity picker, stock urgency, and related products
- 🛒 **Cart** — slide-over drawer + full cart page, quantity steppers, free-
  shipping progress bar, localStorage persistence
- 💳 **Checkout** — validated contact/shipping/payment form with a simulated
  processing step (no real payments)
- 🧾 **Order confirmation** (`/order/[id]`) — receipt with items, totals, and
  shipping details stored in localStorage
- 📱 Fully responsive with a mobile menu, sticky header, and announcement bar

## Tech stack

- Next.js 16 (App Router, RSC, static generation for product pages)
- React 19, TypeScript
- Tailwind CSS v4 (custom `@theme` design tokens)
- `next/font` — Fraunces (display) + Inter (body)
- Generated product photography in `public/images`

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run start    # serve production build
```

## Project structure

```
src/
  app/            # routes: /, /products, /products/[slug], /cart, /checkout, /order/[id]
  components/     # Header, Footer, CartDrawer, ProductCard, BuyBox, Catalog, …
  lib/            # products data, cart state, orders, utils
```
