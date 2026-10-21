/**
 * Shared Blog / Journal types.
 *
 * Mirrors the API contract in `backend/src/services/blog.service.ts`
 * (`decoratePost` / `decorateFullPost`) — publication_date, reading_minutes
 * and is_scheduled are derived server-side, never re-invented in the UI.
 */

export interface BlogAuthor {
  id?: number;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  name?: string | null;
}

export interface BlogCategoryRef {
  id: number;
  name: string;
  slug?: string | null;
}

export interface BlogPostCard {
  id: number;
  title: string;
  slug: string;
  excerpt?: string | null;
  cover_image_url?: string | null;
  tags?: string[];
  status?: string;
  /** Backend-derived: published_at, falling back to created_at. */
  publication_date?: string | null;
  /** Backend-derived: estimated reading time in minutes. */
  reading_minutes?: number;
  is_scheduled?: boolean;
  is_featured?: boolean;
  views?: number;
  seo_title?: string | null;
  seo_description?: string | null;
  created_at?: string;
  updated_at?: string;
  author?: BlogAuthor | null;
  category?: BlogCategoryRef | null;
}

export interface BlogPostFull extends BlogPostCard {
  body: string;
  published_at?: string | null;
  related?: BlogPostCard[];
}

export interface BlogCategory extends BlogCategoryRef {
  published_count?: number;
  created_at?: string;
}
