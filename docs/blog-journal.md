# WMPC Journal — Blog & Articles

**Status:** implemented and tested in this repository (2026-10-21). Sample
articles are labelled as sample content; no fabricated news, authors or
publication dates are seeded. Not a claim of editorial launch readiness —
real articles and a named editorial owner remain an operational task.

The public Blog (`/blog`) is the reader-facing side of the WMPC Journal. The
editor at Dashboard → **Journal editor** (`/dashboard/admin/blog`) is its
management side; both run on the same CMS tables and the same API, so what an
editor saves is exactly what a reader gets.

---

## 1. What already existed (audit before building)

The repository already shipped a blog precursor to the Enterprise CMS:

| Piece | Location | Verdict |
| --- | --- | --- |
| `BlogCategory` / `BlogPost` models (status enum, SEO fields, featured flag, tags, cover image, views) | `backend/prisma/schema.prisma` | **Reused.** One additive column added (§3). |
| Public reads + admin writes | `backend/src/services/blog.service.ts`, `backend/src/controllers/blog.controller.ts`, `backend/src/routes/blog.routes.ts` | **Extended.** Publication workflow, search, categories, related articles, author control, uploads. |
| Public listing | `frontend/src/app/blog/page.tsx` | **Extended.** Heading and introduction kept byte-for-byte; Articles section added beneath. |
| Article page | `frontend/src/app/blog/[slug]/page.tsx` | **Rewritten** (it rendered the raw body as a single text node, exposed no related articles or sharing, and swallowed the body gap). |
| Admin form | `frontend/src/app/dashboard/admin/blog/page.tsx` | **Rewritten** into a real editor (the old form could only create a post and toggle status). |
| Sitemap | `frontend/src/app/sitemap.ts` | **Hardened** — published-only + `is_scheduled` guard. |
| Design system | `frontend/src/components/ui/*`, Tailwind theme, `--wmpc-*` tokens | **Reused.** No new visual language introduced. |

Nothing was duplicated: there is one Blog page, one article route and one
editor.

---

## 2. Public experience

### `/blog`

1. The existing introduction is unchanged: eyebrow **Journal**, heading
   **Latest from the marketplace**, description *Buying guides, vendor stories
   and platform news — published for the WMPC community.*
2. Beneath it, the **Latest Articles** section renders server-side (so articles
   are indexable without JavaScript) and then provides:
   - a featured (wide) card for a `is_featured` article or the newest one;
   - responsive card grid — 1 column on mobile, 2 on tablet, 3 on desktop;
   - search across **title, excerpt and body** (debounced, 350 ms);
   - category filters with live published counts;
   - pagination (`Prev / 1 / 2 / Next`);
   - a state-aware empty view: “no articles match your search” vs. “no
     articles published yet”, with a reset action;
   - loading skeletons and an inline retry on network failure.
3. Filter state lives in the URL (`?q=&category=&page=`), so a filtered view is
   linkable and survives refresh.

### `/blog/<slug>`

- Server-rendered article page with the title, hero image, author (avatar when
  set, initials otherwise), publication date, reading time and category.
- Body content is Markdown rendered by an **allow-listed parser**
  (`frontend/src/lib/blog/articleContent.ts`): headings, paragraphs, lists,
  quotes, images, links, inline code and fenced code. Raw HTML is never
  injected — there is no `dangerouslySetInnerHTML` on the article surface.
- **Related articles**: up to three, preferring the same category and falling
  back to the newest published articles.
- **Sharing**: native share sheet where supported, plus copy-link and
  WhatsApp / X / Facebook / LinkedIn / email links. No third-party script.
- **Back to the Blog** navigation at the top breadcrumb and bottom of the
  article.
- Unknown, draft, archived or not-yet-due slugs render
  `frontend/src/app/blog/[slug]/not-found.tsx` — deliberately indistinguishable
  from a URL that never existed.

---

## 3. Publication model

`blog_posts` gained one nullable column:

```sql
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMP(3);
```

Migration: `backend/prisma/migrations/20261021120000_blog_articles/migration.sql`
(additive only; backfills existing `PUBLISHED` rows with `created_at`, then adds
`(status, published_at)` index).

| Stored state | Publicly readable? |
| --- | --- |
| `DRAFT` | Never |
| `ARCHIVED` | Never |
| `PUBLISHED`, `published_at` in the past (or `NULL` = legacy row) | Yes |
| `PUBLISHED`, `published_at` in the future (**scheduled**) | Only after that instant |

The rule lives in two pure functions in `backend/src/services/blog.service.ts`:

- `isPubliclyVisible(post, now)` — the predicate;
- `visibilityFilter(now)` — the Prisma filter (`status = PUBLISHED` **and**
  (`published_at IS NULL` or `published_at <= now`)).

Every public query composes them: listing, by-slug detail, related articles,
category counts and the sitemap feed. They are combined inside `AND`, so a
search term can never widen the visibility rule.

`resolvePublication(existing, input, now)` derives the stored state on write:

- publishing without a date stamps `now` (the original date is preserved on
  later edits);
- publishing with a future date schedules;
- unpublishing keeps the historic date;
- an invalid date is rejected, never stored as `Invalid Date`.

Admins see the derived **SCHEDULED** status (`PUBLISHED` + future timestamp) in
the editor and via `GET /api/v1/blog/admin/posts?status=SCHEDULED`. No new enum
value was added.

---

## 4. API

Public (no auth, published-only):

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/v1/blog/posts` | `page`, `limit` (≤100), `q`, `category` (slug), `categoryId` |
| `GET` | `/api/v1/blog/posts/:slug` | 404 for anything not publicly visible; includes `related[]` |
| `GET` | `/api/v1/blog/categories` | includes `published_count` |

Editor (`ADMIN` / `SUPER_ADMIN`):

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/v1/blog/admin/posts` | all statuses; `status=ALL\|DRAFT\|PUBLISHED\|SCHEDULED\|ARCHIVED` |
| `GET` | `/api/v1/blog/admin/posts/:slug` | preview/edit read, no view increment |
| `POST` | `/api/v1/blog/posts` | create (draft by default) |
| `PUT` | `/api/v1/blog/posts/:slug` | partial update; slug conflicts return `409 SLUG_CONFLICT` |
| `POST` | `/api/v1/blog/categories` | create a category |
| `POST` | `/api/v1/blog/admin/media` | multipart cover upload (`file`), returns `{ url }` |

Response decoration (added server-side, never re-derived in the UI):
`publication_date`, `reading_minutes`, `is_scheduled`, `author.name`.
List cards omit `body` to keep the payload small.

Validation and safety:

- slugs are normalized (`normalizeSlug`) and unique platform-wide;
- authors must be `ADMIN`/`SUPER_ADMIN` accounts (`assertStaffAuthor`);
- cover images accept only `http(s)` URLs or `/uploads/...` paths — `javascript:`
  and `data:` values are rejected (`safeCoverImageUrl`);
- uploads reuse the shared middleware (local disk in development, private S3 +
  malware scan in staging/production) and reject non-image files.

---

## 5. Editor workflow

`/dashboard/admin/blog` (ADMIN / SUPER_ADMIN):

- create, edit, save as draft, publish, unpublish and archive;
- **preview** any status before publication (bold notice when the article is
  not publicly visible);
- schedule by publishing with a future date;
- upload a featured image or paste an existing URL, with a live thumbnail;
- set title, slug, excerpt, category, author, tags, publication date, featured
  flag and SEO title/description;
- filter the list by status (including scheduled), search by title/content,
  and open the public page with one click;
- create categories inline.

---

## 6. SEO and sharing

- Per-article `<title>`, meta description (SEO override → excerpt → body),
  canonical URL, Open Graph (`article` type with published/modified times,
  author, section) and Twitter card — all via `frontend/src/lib/seo.ts`.
- `BlogPosting` JSON-LD with headline, description, image, dates, author,
  publisher and `mainEntityOfPage`; `BreadcrumbList` on both the list and the
  article page; `Blog` schema on `/blog`.
- Only published, due articles appear in `frontend/src/app/sitemap.ts`;
  `lastModified` uses the real publication date.
- Unpublished articles respond `404` and their metadata is never emitted, so
  they cannot be indexed, fetched by a public feed, or discovered from the
  sitemap.

---

## 7. Sample content

`backend/prisma/blog-sample-content.mjs` seeds four categories (Buying Guides,
Vendor Stories, Marketplace News, Tips & Advice) and 23 sample articles on a fresh
install: 21 published, one **draft**, one **scheduled**. To populate the isolated
local preview without a full seed, run `npm run db:local:blog` in `backend` after
`npm run db:local:reference`. This local-only command creates a deactivated
preview editorial placeholder and preserves existing editorial content. It can
upgrade an untouched default cover on an article owned by that local preview
identity; editor-selected covers are left alone. The copy describes
behaviour that exists in this repository (order statuses, escrow release,
auction extensions, gift-card redemption, vendor onboarding) and is written in
the product's own voice.

Honesty rules applied:

- no invented news events, named journalists or testimonials;
- articles are attributed to the seeded super-admin account (a real, editable
  user), never to a fictional author;
- publication dates are relative to seed time (`publishedOffsetDays`), so
  nothing is back-dated;
- every seeded article carries the `sample-content` tag; the public card and
  article show a **Sample article** note so a reader is never misled.

Re-seeding is idempotent (upsert by slug) and **does not overwrite** edits made
in the editor.

The 21 public samples each use a different topic-matched AI-generated editorial
illustration in `frontend/public/images/blog/`; the images do not depict real
WMPC customers. Older text-based PNG covers are generated by
`backend/scripts/generate-blog-covers.mjs` and remain available for the draft,
scheduled article and existing editorial content. Existing hosted posts retain
their editor-selected covers when the seed is rerun.

---

## 8. Testing

| Suite | Coverage |
| --- | --- |
| `backend/tests/blogArticles.test.ts` | visibility (draft/archived/scheduled/past), publication resolution, reading time, slug normalization, cover-URL safety, update whitelist, response decoration |
| `frontend/tests/blog/articleContent.test.ts` | block parsing, inline formatting, URL allow-list (no `javascript:`/`data:`), summary and hero helpers |
| `frontend/tests/blog/blogArticles.test.tsx` | card rendering/linking, sample marker, author fallback, body rendering, category filter, search, pagination, both empty states, featured de-duplication |

Manual API verification performed against a live stack: public list hides draft
and scheduled articles (404 by slug), admin preview returns them, publish →
public, schedule → private again, slug conflict `409`, unsafe cover `400`,
upload → `/uploads/...` served, archive → 404.

---

## 9. Limitations (honest list)

- **No scheduled-publish cron is required** — visibility is evaluated at read
  time, so a scheduled article becomes public at the right instant without a
  background job. Pages cached with ISR (`revalidate = 300`) can lag up to five
  minutes.
- **On-demand revalidation is not wired.** Publishing does not currently send a
  `revalidateTag('blog')` webhook; the sitemap and article pages refresh on
  their ISR window instead.
- **Server-side API origin must be absolute.** Server Components cannot use the
  browser's relative `/api/v1` proxy path, so
  `frontend/src/lib/serverApi.ts` resolves `API_INTERNAL_URL` → absolute
  `NEXT_PUBLIC_API_URL` → `http://127.0.0.1:5000/api/v1`. Before this, an
  article page caught the failed fetch and rendered a 404 for a published
  article; the same bug silently emptied every dynamic sitemap route (the
  sitemap also requested `limit=5000`, which the API rejects, so products and
  articles were missing entirely). Both are fixed — the sitemap now paginates
  at 100 rows/page.
- **No rich-text WYSIWYG.** The editor is Markdown with a live preview; images
  are inserted as Markdown. This keeps the renderer allow-listed and auditable.
- **No revision history or editorial approval chain.** Edits are immediate and
  audited only by `updated_at`.
- **No dedicated `EDITOR` role.** Authoring is limited to `ADMIN` and
  `SUPER_ADMIN` until an editorial role exists in the RBAC seed.
- **No view-count de-duplication** — `views` increments per detail request.
