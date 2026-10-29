import type { Breakpoint, BuilderNode, RenderedDocument } from '@/lib/builder/types';
import { buildStylesheet } from '@/lib/builder/styles';
import { WIDGET_RENDERERS } from './widgets';

// ============================================================
// Storefront renderer (server component).
//
// Converts the stored node tree into React (spec §35/§36). What ships to the
// customer is HTML + one scoped <style> block — the editor, the widget
// inspector and the drag-and-drop code are never part of this bundle (§39),
// and a customer cannot tell the page was built visually (§42).
// ============================================================

/** Allow-listed binding sources, mirroring backend BINDABLE_FIELDS. */
const BINDABLE: Record<string, string[]> = {
  product: ['id', 'name', 'title', 'slug', 'description', 'price', 'currency', 'stock', 'sku', 'average_rating', 'rating_count', 'images', 'category.name', 'category.slug', 'vendor.name'],
  category: ['id', 'name', 'slug', 'description', 'product_count'],
  collection: ['id', 'name', 'slug', 'description'],
  store: ['id', 'name', 'business_name', 'description', 'logo_url', 'rating', 'product_count', 'is_verified'],
  review: ['id', 'rating', 'title', 'body', 'author_initials', 'created_at'],
  page: ['id', 'title', 'slug', 'excerpt', 'cover_image_url'],
};

function readPath(record: Record<string, unknown> | null | undefined, field: string): unknown {
  if (!record) return undefined;
  return field.split('.').reduce<unknown>((acc, part) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined), record);
}

/**
 * Apply a loop row to a template node: any binding whose source matches the
 * row's binding source is replaced by the row's value. The allow-list is
 * re-checked here as well as on the server — a tree edited around the API
 * still cannot bind a private field.
 */
function bindNode(node: BuilderNode, bindingSource: string, row: Record<string, unknown>, index: number): BuilderNode {
  const props = { ...(node.props ?? {}) };
  for (const [prop, binding] of Object.entries(node.bindings ?? {})) {
    if (binding.source !== bindingSource && binding.source !== 'loop') continue;
    if (!(BINDABLE[bindingSource] ?? []).includes(binding.field) && binding.source !== 'loop') continue;
    const value = readPath(row, binding.field);
    props[prop] = value === undefined || value === null || value === '' ? (binding.fallback ?? '') : value;
  }
  return {
    ...node,
    id: `${node.id}-i${index}`,
    props,
    children: node.children?.map((child) => bindNode(child, bindingSource, row, index)),
  };
}

function RenderNode({ node, data }: { node: BuilderNode; data: Record<string, unknown> }) {
  const renderer = WIDGET_RENDERERS[node.type];
  if (!renderer) {
    // Forward-compatibility: a widget this frontend build does not know about
    // renders as nothing rather than crashing the whole storefront page.
    return null;
  }
  const nodeData = data[node.id];

  // A loop repeats its own children once per resolved row, with that row bound
  // into each copy. Everything else renders its children as designed.
  let children: React.ReactNode | undefined;
  if (node.type === 'loop') {
    const payload = nodeData as { rows?: Array<Record<string, unknown>>; bindingSource?: string } | null;
    const rows = Array.isArray(payload?.rows) ? payload!.rows : [];
    const bindingSource = payload?.bindingSource ?? 'product';
    children = rows.flatMap((row, index) =>
      (node.children ?? []).map((child) => {
        const bound = bindNode(child, bindingSource, row, index);
        // The row is exposed to leaf widgets (product cards etc.) as their data.
        return <RenderNode key={bound.id} node={bound} data={{ ...data, [bound.id]: row }} />;
      })
    );
  } else if (node.children?.length) {
    children = node.children.map((child) => <RenderNode key={child.id} node={child} data={data} />);
  }

  return (
    <div data-wb={node.id} className={node.className}>
      {renderer({ node, data: nodeData, children })}
    </div>
  );
}

export default function BuilderRenderer({
  document,
  scopeId = 'wb-doc',
  viewport,
}: {
  document: RenderedDocument;
  scopeId?: string;
  viewport?: Breakpoint;
}) {
  const css = buildStylesheet(document.tree.root, scopeId, document.theme);
  return (
    <div id={scopeId} className="wb-scope" data-wb-viewport={viewport}>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <RenderNode node={document.tree.root} data={document.data ?? {}} />
    </div>
  );
}

/** Next.js metadata from the document's SEO block (§37). */
export function builderMetadata(document: RenderedDocument) {
  const seo = document.seo ?? {};
  return {
    title: seo.seoTitle || document.title,
    description: seo.metaDescription,
    alternates: seo.canonicalUrl ? { canonical: seo.canonicalUrl } : undefined,
    robots: seo.noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: seo.seoTitle || document.title,
      description: seo.metaDescription,
      images: seo.ogImage ? [seo.ogImage] : undefined,
    },
  };
}
