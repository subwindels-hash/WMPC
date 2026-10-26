import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import EventDetailPageClient from '@/components/events/EventDetailPage.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { serverApiBase } from '@/lib/serverApi';

/**
 * Event detail page — server component emits metadata + Event JSON-LD.
 */

// Absolute server-side origin (lib/serverApi): the public '/api/v1' proxy
// path is not resolvable by Node's fetch, which silently emptied SEO data.
const apiBase = serverApiBase();

async function fetchEvent(id: number) {
  try {
    const res = await fetch(`${apiBase}/events/${id}`, {
      next: { revalidate: 300, tags: [`event:${id}`] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as null | {
      id: number;
      title?: string;
      name?: string;
      description?: string | null;
      start_at?: string | null;
      end_at?: string | null;
      location?: string | { venue?: string; city?: string; country?: string } | null;
      image_url?: string | null;
      cover_image_url?: string | null;
      is_virtual?: boolean;
      organizer?: { business_name?: string | null } | null;
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const eventId = Number(id);
  const path = `/events/${eventId}`;
  const fallback = buildMetadata({
    title: 'Event — WMPC',
    description: 'Discover conferences, workshops and events on WINDELS Marketplace Community.',
    path,
  });
  if (!Number.isSafeInteger(eventId) || eventId <= 0) return fallback;
  const event = await fetchEvent(eventId);
  if (!event) return fallback;
  const title = event.title || event.name || 'Event';
  return buildMetadata({
    title: `${title} | WMPC Events`,
    description: (event.description || `Join ${title} on WMPC.`).slice(0, 155),
    path,
    image: event.cover_image_url || event.image_url || undefined,
    type: 'website',
  });
}

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const eventId = Number(id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) notFound();
  const event = await fetchEvent(eventId);

  const blocks: Record<string, unknown>[] = [];
  if (event) {
    const title = event.title || event.name || 'Event';
    const image = event.cover_image_url || event.image_url;
    // Schema.org Event — only include location when real (no placeholders).
    const eventSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': event.is_virtual ? 'Event' : 'Event',
      name: title,
      description: event.description || undefined,
      image: image || undefined,
      startDate: event.start_at || undefined,
      endDate: event.end_at || undefined,
      organizer: event.organizer?.business_name ? { '@type': 'Organization', name: event.organizer.business_name } : undefined,
    };
    if (event.is_virtual) {
      eventSchema.location = { '@type': 'VirtualLocation', url: `https://www.windelslife.com/events/${eventId}` };
      eventSchema.eventAttendanceMode = 'https://schema.org/OnlineEventAttendanceMode';
    } else if (event.location) {
      const locObj = typeof event.location === 'string'
        ? { name: event.location, city: undefined as string | undefined, country: undefined as string | undefined }
        : { name: (event.location as any).venue || (event.location as any).name || 'Venue', city: (event.location as any).city, country: (event.location as any).country };
      eventSchema.location = { '@type': 'Place', name: locObj.name, address: locObj.city ? { '@type': 'PostalAddress', addressLocality: locObj.city, addressCountry: locObj.country || 'NG' } : undefined };
      eventSchema.eventAttendanceMode = 'https://schema.org/OfflineEventAttendanceMode';
    }
    blocks.push(eventSchema);
    blocks.push(breadcrumbSchema([
      { name: 'Home', url: '/' },
      { name: 'Events', url: '/events' },
      { name: title },
    ]));
  }

  return (
    <>
      {blocks.length > 0 && <JsonLd data={blocks} />}
      <EventDetailPageClient />
    </>
  );
}

export const revalidate = 300;
