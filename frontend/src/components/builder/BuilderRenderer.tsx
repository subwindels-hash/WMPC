import type { BuilderNode, RenderedDocument } from '@/lib/builder/types';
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

function RenderNode({ node, data }: { node: BuilderNode; data: Record<string, unknown> }) {
  const renderer = WIDGET_RENDERERS[node.type];
  if (!renderer) {
    // Forward-compatibility: a widget this frontend build does not know about
    // renders as nothing rather than crashing the whole storefront page.
    return null;
  }
  const children = node.children?.length
    ? node.children.map((child) => <RenderNode key={child.id} node={child} data={data} />)
    : undefined;

  return (
    <div data-wb={node.id} className={node.className}>
      {renderer({ node, data: data[node.id], children })}
    </div>
  );
}

export default function BuilderRenderer({ document, scopeId = 'wb-doc' }: { document: RenderedDocument; scopeId?: string }) {
  const css = buildStylesheet(document.tree.root, scopeId, document.theme);
  return (
    <div id={scopeId} className="wb-scope">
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
