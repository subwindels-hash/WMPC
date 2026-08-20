# WMPC Newsletter Email Builder

## Purpose

WMPC now includes its own newsletter design, subscription, audience and delivery system. It does not depend on Mailchimp, Campaign Monitor, ConvertKit or another newsletter SaaS. Email leaves WMPC only through the platform's existing SMTP transport.

## Users

- Every authenticated WMPC customer, user and vendor can subscribe or unsubscribe from **My Profile → WMPC Newsletter**.
- Only explicit subscribers (`NotificationPreference`, channel `EMAIL`, `email_enabled=true`) enter a newsletter audience.
- Admins and Super Admins can build templates, inspect subscriber audiences and create/send campaigns.
- Only Super Admins can delete templates.

## Builder

Open `/dashboard/admin/newsletters`.

The responsive block builder supports:

- Hero
- Text
- Image
- Button
- Divider
- Compliance footer / preference link

The workspace provides reusable templates, block ordering, live sandboxed preview, subject/preheader editing, recipient counts, audience selection, draft creation, scheduling and immediate sending.

All content is escaped server-side. Images and buttons allow only HTTPS or same-origin URLs. Templates are stored in the existing `EmailTemplate` system with a `newsletter_` namespace. Campaigns use the existing `Campaign`, notification queue, preference and delivery systems rather than creating a parallel marketing stack.

## Audiences

- `SUBSCRIBED_ALL` — every explicitly subscribed active WMPC user
- `SUBSCRIBED_CUSTOMERS` — subscribed customers
- `SUBSCRIBED_VENDORS` — subscribed vendors

Tenant context and PostgreSQL RLS remain active during template, subscriber and campaign operations.

## Delivery

1. Admin saves a newsletter template.
2. Admin creates a campaign for an audience.
3. WMPC resolves only active explicit subscribers.
4. The existing BullMQ notification queue dispatches one recipient job at a time.
5. The existing notification worker renders `first_name`, `last_name`, `email` and `unsubscribe_url` per recipient.
6. SMTP delivery uses five attempts with exponential backoff.
7. Existing campaign and notification delivery records provide status and analytics.

## API

All endpoints require authentication.

### Customer/user/vendor self-service

- `GET /api/v1/newsletters/subscription`
- `PUT /api/v1/newsletters/subscription` `{ "subscribed": true|false }`

### Admin workspace

- `GET|POST /api/v1/newsletters/templates`
- `PUT|DELETE /api/v1/newsletters/templates/:name`
- `POST /api/v1/newsletters/preview`
- `GET /api/v1/newsletters/subscribers?audience=ALL|CUSTOMERS|VENDORS`
- `POST /api/v1/newsletters/campaigns`
- `POST /api/v1/newsletters/campaigns/:id/send`

## Security

- Builder and subscriber-directory routes enforce Admin/Super Admin RBAC.
- Subscription changes always use the authenticated user's ID; users cannot modify another account.
- Subscriber queries require explicit email opt-in.
- Server rendering escapes HTML and rejects unsafe URL protocols.
- Preview uses a sandboxed iframe.
- Tenant context and existing RLS policies protect all records.
