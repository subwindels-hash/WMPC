// Product media shaping for public product reads (no I/O; safe to unit-test).

/**
 * Split a product's media rows into the public shapes the storefront reads:
 *  - `media`: image rows only (the long-standing contract every image consumer uses);
 *  - `videos`: vendor video rows (ProductMedia type 'video') plus the dedicated
 *    ProductVideo rows, de-duplicated by URL, in vendor order.
 * Non-image, non-video media (documents, audio) is dropped from the gallery.
 */
export function shapeProductMedia<T extends Record<string, unknown>>(product: T): T {
  if (!product || typeof product !== 'object') return product;
  const rows = (Array.isArray(product.media) ? product.media : []) as Array<Record<string, unknown>>;
  const legacyVideos = (Array.isArray(product.videos) ? product.videos : []) as Array<Record<string, unknown>>;
  const images = rows.filter((row) => row.type === 'image' || row.type === undefined);
  const videoRows = rows
    .filter((row) => row.type === 'video')
    .map((row) => ({ id: Number(row.id), url: String(row.url), thumbnail: null, duration_sec: null }));
  const seen = new Set<string>();
  const videos = [...videoRows, ...legacyVideos.map((video) => ({
    id: Number(video.id),
    url: String(video.url),
    thumbnail: (video.thumbnail as string | null | undefined) ?? null,
    duration_sec: (video.duration_sec as number | null | undefined) ?? null,
  }))].filter((video) => {
    if (!video.url || seen.has(video.url)) return false;
    seen.add(video.url);
    return true;
  });
  return { ...product, media: images, videos };
}
