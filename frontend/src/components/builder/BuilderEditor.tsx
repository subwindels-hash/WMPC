'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Breakpoint,
  BuilderCatalog,
  BuilderNode,
  BuilderQuery,
  BuilderTheme,
  BuilderTree,
  WidgetDefinition,
} from '@/lib/builder/types';
import {
  SECTION_PRESETS,
  STARTER_PAGE_TEMPLATES,
  countNodes,
  duplicateNode,
  emptyTree,
  findNode,
  findNodeLocation,
  findParent,
  insertNode,
  moveNode,
  moveSibling,
  newNodeId,
  removeNode,
  replaceNode,
} from '@/lib/builder/types';
import { inlineStylesFor } from '@/lib/builder/styles';
import BuilderRenderer from './BuilderRenderer';
import { WIDGET_RENDERERS } from './widgets';
import MediaPicker, { type MediaAsset } from './MediaPicker';
import FormDesigner from './FormDesigner';

type HistoryState = { past: BuilderTree[]; present: BuilderTree; future: BuilderTree[] };
type LeftTab = 'components' | 'sections' | 'saved' | 'layers';
type StyleTab = 'content' | 'layout' | 'typography' | 'background' | 'spacing' | 'animation' | 'visibility' | 'advanced';
type DropZone = 'before' | 'after' | 'inside';

interface DropTargetState {
  targetId: string;
  zone: DropZone;
}

type DragPayload =
  | { kind: 'widget'; widgetType: string }
  | { kind: 'preset'; presetId: string }
  | { kind: 'saved'; componentId: number }
  | { kind: 'move'; nodeId: string };

export interface SavedComponentItem {
  id: number;
  name: string;
  slug: string;
  category?: string;
  is_shared?: boolean;
  vendor_id?: number | null;
  tree: BuilderTree;
}

export interface EditorProps {
  initialTree: BuilderTree;
  /** Bumped when the parent replaces the tree externally (e.g. version restore or conflict reload). */
  externalSyncKey?: number;
  widgets: WidgetDefinition[];
  dirty: boolean;
  onChange: (tree: BuilderTree) => void;
  canWriteCode?: boolean;
  /** Resolved live data for dynamic widgets on the canvas (products, services, store info, reviews). */
  liveData?: Record<string, unknown>;
  theme?: BuilderTheme | null;
  catalog?: BuilderCatalog | null;
  savedComponents?: SavedComponentItem[];
  onSaveComponent?: (name: string, subtree: BuilderNode) => Promise<void>;
  onDeleteComponent?: (id: number) => Promise<void>;
  onRequestSave?: () => void;
  previewMode?: boolean;
  onTogglePreviewMode?: (next: boolean) => void;
  device?: Breakpoint;
  onDeviceChange?: (device: Breakpoint) => void;
}

const MAX_UNDO_STEPS = 60;
const DEVICE_WIDTH: Record<Breakpoint, string> = { desktop: '100%', tablet: '768px', mobile: '390px' };
const STYLE_TABS: readonly StyleTab[] = ['content', 'layout', 'typography', 'background', 'spacing', 'animation', 'visibility', 'advanced'];

const RESIZABLE_HEIGHT_WIDGETS = new Set(['spacer', 'hero', 'banner', 'image', 'video', 'map', 'section', 'container']);

const MEDIA_PROPS = new Set(['src', 'image', 'poster', 'logo', 'captions']);

function buildDefaultNode(type: string, widgets: WidgetDefinition[]): BuilderNode {
  const id = newNodeId();
  const def = widgets.find((w) => w.type === type);
  switch (type) {
    case 'section':
      return {
        id,
        type: 'section',
        styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px' }, mobile: { padding: '16px' } },
        children: [],
      };
    case 'container':
      return {
        id,
        type: 'container',
        styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' } },
        children: [],
      };
    case 'row':
      return {
        id,
        type: 'row',
        props: { reverse: false },
        styles: { desktop: { display: 'flex', flexDirection: 'row', gap: '16px', padding: '8px 0' } },
        children: [
          { id: newNodeId(), type: 'column', styles: { desktop: { padding: '12px' } }, children: [] },
          { id: newNodeId(), type: 'column', styles: { desktop: { padding: '12px' } }, children: [] },
        ],
      };
    case 'grid':
      return {
        id,
        type: 'grid',
        props: { columns: 3, gap: 16 },
        children: [],
      };
    case 'heading':
      return { id, type: 'heading', props: { text: 'Section Heading', level: 2 } };
    case 'text':
      return { id, type: 'text', props: { text: 'Write clear, helpful details about your products, fulfilment standards, or store policies.' } };
    case 'richtext':
      return { id, type: 'richtext', props: { html: '<p>Share your brand story, warranty coverage, or wholesale ordering instructions.</p>' } };
    case 'button':
      return { id, type: 'button', props: { label: 'Shop Catalogue', href: '#catalogue', variant: 'primary', size: 'md' } };
    case 'link':
      return { id, type: 'link', props: { label: 'Learn more →', href: '#' } };
    case 'image':
      return { id, type: 'image', props: { src: '', alt: 'Storefront image', objectFit: 'cover', borderRadius: '12px' } };
    case 'spacer':
      return { id, type: 'spacer', props: { height: 32 } };
    case 'divider':
      return { id, type: 'divider', props: { thickness: 1, color: '#e5e7eb', style: 'solid' } };
    case 'hero':
      return {
        id,
        type: 'hero',
        props: {
          heading: 'Welcome to Our Storefront',
          subheading: 'Browse verified products, transparent pricing, and dependable WMPC fulfilment.',
          buttonLabel: 'Explore Products',
          buttonHref: '#catalogue',
          align: 'left',
          overlay: true,
          minHeight: 320,
        },
      };
    case 'banner':
      return {
        id,
        type: 'banner',
        props: {
          heading: 'Special Storefront Offer',
          body: 'Highlight seasonal discounts, new arrivals, or trade pricing for bulk buyers.',
          buttonLabel: 'Shop Offer',
          href: '#catalogue',
          align: 'left',
        },
      };
    case 'cta':
      return {
        id,
        type: 'cta',
        props: {
          heading: 'Need a custom quote or bulk order?',
          body: 'Message our team directly on WMPC for tailored pricing and delivery schedules.',
          buttonLabel: 'Contact Store',
          buttonHref: '/messages',
          align: 'center',
        },
      };
    case 'store_header':
      return {
        id,
        type: 'store_header',
        props: { showBanner: true, showLogo: true, showDescription: true, showRating: true, showVerified: true, showContact: true },
      };
    case 'store_contact':
      return {
        id,
        type: 'store_contact',
        props: { heading: 'Contact Our Store', showEmail: true, showPhone: true, showChat: true, showLocation: true },
      };
    case 'seller_card':
      return { id, type: 'seller_card', props: { showRating: true, showDescription: true, showProductsLink: true } };
    case 'product_grid':
    case 'featured_products':
    case 'best_sellers':
    case 'new_arrivals':
    case 'store_products':
      return { id, type, props: { columns: 4, limit: 8, showPrice: true, showRating: true, showAddToCart: true } };
    case 'service_list':
      return {
        id,
        type: 'service_list',
        props: { columns: 3, limit: 6, showPrice: true, showDuration: true, showDeliveryMode: true, buttonLabel: 'View Service' },
      };
    case 'featured_collections':
      return { id, type: 'featured_collections', props: { columns: 3, limit: 6, showDescription: true, showCount: true } };
    case 'product_categories':
    case 'store_categories':
      return { id, type, props: { columns: 4, limit: 8, showCount: true } };
    case 'store_reviews':
    case 'product_reviews':
      return { id, type, props: { limit: 6 } };
    case 'newsletter':
      return {
        id,
        type: 'newsletter',
        props: {
          heading: 'Join Our Store Updates',
          body: 'Receive updates on restocks, new arrivals, and special offers.',
          placeholder: 'Enter your email address',
          buttonLabel: 'Subscribe',
        },
      };
    case 'faq':
    case 'accordion':
      return {
        id,
        type,
        props: {
          items: [
            { question: 'How fast do orders ship?', answer: 'Orders are processed promptly and tracked through your WMPC order dashboard.' },
            { question: 'Can I request bulk pricing?', answer: 'Yes — message our store directly for trade and volume quotes.' },
          ],
        },
      };
    case 'tabs':
      return {
        id,
        type: 'tabs',
        props: {
          items: [
            { title: 'Overview', body: 'Detailed information about our products and quality standards.' },
            { title: 'Shipping & Returns', body: 'Protected by WMPC order tracking and store return policies.' },
          ],
        },
      };
    case 'testimonials':
      return {
        id,
        type: 'testimonials',
        props: {
          columns: 2,
          items: [
            { quote: 'Add a verified buyer quote or leave this section out in favour of live Store Reviews.', author: 'Customer Name' },
          ],
        },
      };
    case 'gallery':
      return { id, type: 'gallery', props: { columns: 3, gap: 12, images: [] } };
    case 'social_links':
      return {
        id,
        type: 'social_links',
        props: {
          align: 'left',
          links: [
            { label: 'Instagram', href: 'https://instagram.com', icon: '📸' },
            { label: 'WhatsApp', href: 'https://wa.me', icon: '💬' },
          ],
        },
      };
    case 'countdown':
      return {
        id,
        type: 'countdown',
        props: { label: 'Offer ends', endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString() },
      };
    default:
      return {
        id,
        type,
        props: {},
        ...(def?.container ? { children: [] } : {}),
      };
  }
}

export default function BuilderEditor({
  initialTree,
  externalSyncKey = 0,
  widgets,
  dirty,
  onChange,
  canWriteCode = false,
  liveData = {},
  theme = null,
  catalog = null,
  savedComponents = [],
  onSaveComponent,
  onDeleteComponent,
  onRequestSave,
  previewMode: controlledPreviewMode,
  onTogglePreviewMode,
  device: controlledDevice,
  onDeviceChange,
}: EditorProps) {
  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: initialTree ?? emptyTree(),
    future: [],
  }));
  const [selectedId, setSelectedId] = useState<string>('root');
  const [internalDevice, setInternalDevice] = useState<Breakpoint>('desktop');
  const [internalPreview, setInternalPreview] = useState<boolean>(false);
  const [leftTab, setLeftTab] = useState<LeftTab>('components');
  const [tab, setTab] = useState<StyleTab>('content');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [deletedRecovery, setDeletedRecovery] = useState<{ label: string; restoreTree: BuilderTree; restoreSelectedId: string } | null>(null);
  const [mediaTarget, setMediaTarget] = useState<string | null>(null);
  const [saveBlockName, setSaveBlockName] = useState('');
  const [showSaveBlockPrompt, setShowSaveBlockPrompt] = useState(false);
  const [savingBlock, setSavingBlock] = useState(false);
  const [touchGhostLabel, setTouchGhostLabel] = useState<{ label: string; x: number; y: number } | null>(null);

  const device = controlledDevice ?? internalDevice;
  const setDevice = useCallback((next: Breakpoint) => {
    if (onDeviceChange) onDeviceChange(next);
    else setInternalDevice(next);
  }, [onDeviceChange]);

  const previewMode = controlledPreviewMode ?? internalPreview;
  const setPreviewMode = useCallback((next: boolean) => {
    if (onTogglePreviewMode) onTogglePreviewMode(next);
    else setInternalPreview(next);
  }, [onTogglePreviewMode]);

  const dragPayloadRef = useRef<DragPayload | null>(null);
  const dropTargetRef = useRef<DropTargetState | null>(null);
  const lastAppliedSyncKeyRef = useRef<number>(externalSyncKey);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const touchCleanupRef = useRef<(() => void) | null>(null);

  // Sync when parent restores a version or reloads server draft
  useEffect(() => {
    if (externalSyncKey !== lastAppliedSyncKeyRef.current) {
      lastAppliedSyncKeyRef.current = externalSyncKey;
      const next = initialTree ?? emptyTree();
      setHistory({ past: [], present: next, future: [] });
      setSelectedId('root');
    }
  }, [externalSyncKey, initialTree]);

  // Cleanup any active pointer/touch listeners on unmount
  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      touchCleanupRef.current?.();
    };
  }, []);

  const tree = history.present;
  const widgetMap = useMemo(() => new Map(widgets.map((w) => [w.type, w])), [widgets]);
  const selected = useMemo(() => findNode(tree.root, selectedId) ?? tree.root, [tree.root, selectedId]);
  const definition = widgetMap.get(selected.type);
  const totalNodeCount = useMemo(() => countNodes(tree.root), [tree.root]);

  const applyTreeMutation = useCallback((nextRoot: BuilderNode, nextSelectedId?: string) => {
    if (nextRoot === tree.root) return;
    const nextTree: BuilderTree = { version: 1, root: nextRoot };
    setHistory((current) => ({
      past: [...current.past, current.present].slice(-MAX_UNDO_STEPS),
      present: nextTree,
      future: [],
    }));
    if (nextSelectedId) setSelectedId(nextSelectedId);
    onChange(nextTree);
  }, [tree.root, onChange]);

  const undo = useCallback(() => {
    setHistory((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      onChange(previous);
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future].slice(0, MAX_UNDO_STEPS),
      };
    });
    setDeletedRecovery(null);
  }, [onChange]);

  const redo = useCallback(() => {
    setHistory((current) => {
      if (current.future.length === 0) return current;
      const [next, ...rest] = current.future;
      onChange(next);
      return {
        past: [...current.past, current.present].slice(-MAX_UNDO_STEPS),
        present: next,
        future: rest,
      };
    });
  }, [onChange]);

  const isContainerNode = useCallback((node: BuilderNode): boolean => {
    if (node.id === 'root') return true;
    return Boolean(widgetMap.get(node.type)?.container);
  }, [widgetMap]);

  const clearDragState = useCallback(() => {
    dragPayloadRef.current = null;
    dropTargetRef.current = null;
    setDropTarget(null);
    setTouchGhostLabel(null);
  }, []);

  const insertFreshNodeSmart = useCallback((freshNode: BuilderNode) => {
    const currentSelected = findNode(tree.root, selectedId) ?? tree.root;
    if (isContainerNode(currentSelected)) {
      applyTreeMutation(insertNode(tree.root, currentSelected.id, freshNode), freshNode.id);
      return;
    }
    const loc = findNodeLocation(tree.root, currentSelected.id);
    if (loc) {
      applyTreeMutation(insertNode(tree.root, loc.parent.id, freshNode, loc.index + 1), freshNode.id);
      return;
    }
    applyTreeMutation(insertNode(tree.root, 'root', freshNode), freshNode.id);
  }, [tree.root, selectedId, isContainerNode, applyTreeMutation]);

  const addWidgetByClick = useCallback((widgetType: string) => {
    const fresh = buildDefaultNode(widgetType, widgets);
    insertFreshNodeSmart(fresh);
  }, [widgets, insertFreshNodeSmart]);

  const addPresetByClick = useCallback((presetId: string) => {
    const preset = SECTION_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    const built = preset.build();
    // Top-level sections belong in root unless a container is explicitly selected
    const targetParent = selectedId !== 'root' && isContainerNode(selected) && selected.type !== 'section' ? selected.id : 'root';
    if (targetParent === 'root' && selectedId !== 'root') {
      const rootChildLoc = findNodeLocation(tree.root, selectedId);
      if (rootChildLoc && rootChildLoc.parent.id === 'root') {
        applyTreeMutation(insertNode(tree.root, 'root', built, rootChildLoc.index + 1), built.id);
        return;
      }
    }
    applyTreeMutation(insertNode(tree.root, targetParent, built), built.id);
  }, [selectedId, isContainerNode, selected, tree.root, applyTreeMutation]);

  const insertSavedBlock = useCallback((item: SavedComponentItem, asReference = false) => {
    if (asReference) {
      const refNode: BuilderNode = { id: newNodeId(), type: 'component_ref', props: { componentId: item.id } };
      insertFreshNodeSmart(refNode);
      return;
    }
    const srcRoot = item.tree?.root;
    if (!srcRoot) return;
    const cloned = duplicateNode(
      srcRoot.type === 'container' && srcRoot.id === 'root' && srcRoot.children?.length === 1
        ? srcRoot.children[0]
        : { ...srcRoot, type: srcRoot.id === 'root' ? 'section' : srcRoot.type }
    );
    insertFreshNodeSmart(cloned);
  }, [insertFreshNodeSmart]);

  const applyStarterTemplate = useCallback((templateId: string) => {
    const starter = STARTER_PAGE_TEMPLATES.find((t) => t.id === templateId);
    if (!starter) return;
    const built = starter.buildTree();
    applyTreeMutation(built.root, 'root');
  }, [applyTreeMutation]);

  const deleteNodeById = useCallback((id: string) => {
    if (id === 'root') return;
    const target = findNode(tree.root, id);
    if (!target) return;
    const label = widgetMap.get(target.type)?.label ?? target.type;
    const parent = findParent(tree.root, id);
    setDeletedRecovery({ label, restoreTree: tree, restoreSelectedId: id });
    applyTreeMutation(removeNode(tree.root, id), parent?.id ?? 'root');
  }, [tree, widgetMap, applyTreeMutation]);

  const duplicateNodeById = useCallback((id: string) => {
    if (id === 'root') return;
    const target = findNode(tree.root, id);
    const loc = findNodeLocation(tree.root, id);
    if (!target || !loc) return;
    const copy = duplicateNode(target);
    applyTreeMutation(insertNode(tree.root, loc.parent.id, copy, loc.index + 1), copy.id);
  }, [tree.root, applyTreeMutation]);

  const moveSelectedByOffset = useCallback((delta: -1 | 1) => {
    if (selectedId === 'root') return;
    applyTreeMutation(moveSibling(tree.root, selectedId, delta), selectedId);
  }, [selectedId, tree.root, applyTreeMutation]);

  // Execute a drop payload against { targetId, zone }
  const executeDrop = useCallback((payload: DragPayload, target: DropTargetState) => {
    const targetNode = findNode(tree.root, target.targetId);
    if (!targetNode) return;

    let parentId = 'root';
    let insertIndex = (tree.root.children ?? []).length;

    if (target.zone === 'inside' && isContainerNode(targetNode)) {
      parentId = targetNode.id;
      insertIndex = (targetNode.children ?? []).length;
    } else if (targetNode.id === 'root') {
      parentId = 'root';
      insertIndex = (tree.root.children ?? []).length;
    } else {
      const loc = findNodeLocation(tree.root, targetNode.id);
      if (!loc) return;
      parentId = loc.parent.id;
      insertIndex = target.zone === 'before' ? loc.index : loc.index + 1;
    }

    if (payload.kind === 'move') {
      if (payload.nodeId === 'root' || payload.nodeId === target.targetId) return;
      const movedRoot = moveNode(tree.root, payload.nodeId, parentId, insertIndex);
      applyTreeMutation(movedRoot, payload.nodeId);
      return;
    }

    let fresh: BuilderNode | null = null;
    if (payload.kind === 'widget') {
      fresh = buildDefaultNode(payload.widgetType, widgets);
    } else if (payload.kind === 'preset') {
      fresh = SECTION_PRESETS.find((p) => p.id === payload.presetId)?.build() ?? null;
    } else if (payload.kind === 'saved') {
      const saved = savedComponents.find((c) => c.id === payload.componentId);
      if (saved?.tree?.root) {
        const srcRoot = saved.tree.root;
        fresh = duplicateNode(
          srcRoot.type === 'container' && srcRoot.id === 'root' && srcRoot.children?.length === 1
            ? srcRoot.children[0]
            : { ...srcRoot, type: srcRoot.id === 'root' ? 'section' : srcRoot.type }
        );
      }
    }

    if (fresh) {
      applyTreeMutation(insertNode(tree.root, parentId, fresh, insertIndex), fresh.id);
    }
  }, [tree.root, isContainerNode, widgets, savedComponents, applyTreeMutation]);

  // Compute drop zone from pointer coordinates over a node element
  const computeDropTargetFromPoint = useCallback((nodeEl: HTMLElement, clientY: number): DropTargetState | null => {
    const nodeId = nodeEl.getAttribute('data-wb-editor-node');
    if (!nodeId) return null;
    const payload = dragPayloadRef.current;
    if (payload?.kind === 'move') {
      if (payload.nodeId === nodeId) return null;
      const moving = findNode(tree.root, payload.nodeId);
      if (moving && findNode(moving, nodeId)) return null;
    }
    if (nodeId === 'root') {
      return { targetId: 'root', zone: 'inside' };
    }
    const node = findNode(tree.root, nodeId);
    if (!node) return null;
    const rect = nodeEl.getBoundingClientRect();
    const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    const container = isContainerNode(node);

    let zone: DropZone;
    if (container) {
      const empty = (node.children?.length ?? 0) === 0;
      if (empty) zone = 'inside';
      else if (ratio < 0.22) zone = 'before';
      else if (ratio > 0.78) zone = 'after';
      else zone = 'inside';
    } else {
      zone = ratio < 0.5 ? 'before' : 'after';
    }
    return { targetId: nodeId, zone };
  }, [tree.root, isContainerNode]);

  const updateDropIndicator = useCallback((next: DropTargetState | null) => {
    const prev = dropTargetRef.current;
    if (prev?.targetId === next?.targetId && prev?.zone === next?.zone) return;
    dropTargetRef.current = next;
    setDropTarget(next);
  }, []);

  // Touch drag-and-drop helper (mobile / tablet touch screens)
  const startTouchDrag = useCallback((payload: DragPayload, label: string, startEvent: React.TouchEvent) => {
    if (startEvent.touches.length !== 1) return;
    const startTouch = startEvent.touches[0];
    const startX = startTouch.clientX;
    const startY = startTouch.clientY;
    let activated = false;

    const cleanup = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      touchCleanupRef.current = null;
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      const dist = Math.hypot(t.clientX - startX, t.clientY - startY);
      if (!activated) {
        if (dist < 10) return;
        activated = true;
        dragPayloadRef.current = payload;
      }
      if (ev.cancelable) ev.preventDefault();
      setTouchGhostLabel({ label, x: t.clientX, y: t.clientY });
      const hit = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null;
      const nodeEl = hit?.closest?.('[data-wb-editor-node]') as HTMLElement | null;
      if (nodeEl) {
        updateDropIndicator(computeDropTargetFromPoint(nodeEl, t.clientY));
      } else {
        updateDropIndicator(null);
      }
    };

    const onTouchEnd = () => {
      cleanup();
      if (activated && dragPayloadRef.current && dropTargetRef.current) {
        executeDrop(dragPayloadRef.current, dropTargetRef.current);
      }
      clearDragState();
    };

    const onTouchCancel = () => {
      cleanup();
      clearDragState();
    };

    touchCleanupRef.current?.();
    touchCleanupRef.current = cleanup;
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchCancel);
  }, [computeDropTargetFromPoint, updateDropIndicator, executeDrop, clearDragState]);

  // Pointer-based vertical height resize for supported components
  const startHeightResize = useCallback((nodeId: string, startEvent: React.PointerEvent) => {
    startEvent.preventDefault();
    startEvent.stopPropagation();
    const node = findNode(tree.root, nodeId);
    if (!node) return;
    const nodeEl = (startEvent.currentTarget as HTMLElement).closest('[data-wb-editor-node]') as HTMLElement | null;
    const initialHeight = nodeEl ? Math.round(nodeEl.getBoundingClientRect().height) : 120;
    const startY = startEvent.clientY;
    const startRoot = tree.root;
    let latestRoot = startRoot;

    const applyHeightToNode = (target: BuilderNode, px: number): BuilderNode => {
      const clamped = Math.max(16, Math.min(1200, Math.round(px)));
      if (target.type === 'spacer' || target.type === 'map') {
        return { ...target, props: { ...(target.props ?? {}), height: clamped } };
      }
      if (target.type === 'hero') {
        return { ...target, props: { ...(target.props ?? {}), minHeight: clamped } };
      }
      return {
        ...target,
        styles: {
          ...(target.styles ?? {}),
          [device]: { ...(target.styles?.[device] ?? {}), minHeight: `${clamped}px` },
        },
      };
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      resizeCleanupRef.current = null;
    };

    const onMove = (ev: PointerEvent) => {
      const nextHeight = initialHeight + (ev.clientY - startY);
      latestRoot = replaceNode(startRoot, nodeId, (n) => applyHeightToNode(n, nextHeight));
      setHistory((curr) => ({ ...curr, present: { version: 1, root: latestRoot } }));
    };

    const onUp = () => {
      cleanup();
      if (latestRoot !== startRoot) {
        const finalTree: BuilderTree = { version: 1, root: latestRoot };
        const previousSnapshot: BuilderTree = { version: 1, root: startRoot };
        setHistory((curr) => ({
          past: [...curr.past, previousSnapshot].slice(-MAX_UNDO_STEPS),
          present: finalTree,
          future: [],
        }));
        onChange(finalTree);
      }
    };

    resizeCleanupRef.current?.();
    resizeCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [tree.root, device, onChange]);

  // Keyboard shortcuts: Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Ctrl/Cmd+S, Ctrl/Cmd+D, Alt+Up/Down, Delete
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === 's') {
        event.preventDefault();
        onRequestSave?.();
        return;
      }
      if (previewMode) return;
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }
      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if (meta && event.key.toLowerCase() === 'd' && selectedId !== 'root') {
        event.preventDefault();
        duplicateNodeById(selectedId);
      } else if (event.altKey && event.key === 'ArrowUp' && selectedId !== 'root') {
        event.preventDefault();
        moveSelectedByOffset(-1);
      } else if (event.altKey && event.key === 'ArrowDown' && selectedId !== 'root') {
        event.preventDefault();
        moveSelectedByOffset(1);
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId !== 'root') {
        event.preventDefault();
        deleteNodeById(selectedId);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewMode, selectedId, undo, redo, duplicateNodeById, moveSelectedByOffset, deleteNodeById, onRequestSave]);

  // Inspector mutators
  const setProp = useCallback((name: string, value: unknown) => {
    applyTreeMutation(
      replaceNode(tree.root, selected.id, (node) => ({
        ...node,
        props: { ...(node.props ?? {}), [name]: value },
      }))
    );
  }, [tree.root, selected.id, applyTreeMutation]);

  const setStyle = useCallback((propName: string, value: string) => {
    applyTreeMutation(
      replaceNode(tree.root, selected.id, (node) => {
        const bpStyles = { ...(node.styles?.[device] ?? {}) };
        if (value === '') delete bpStyles[propName];
        else bpStyles[propName] = value;
        return { ...node, styles: { ...(node.styles ?? {}), [device]: bpStyles } };
      })
    );
  }, [tree.root, selected.id, device, applyTreeMutation]);

  const clearBreakpointStyles = useCallback(() => {
    if (device === 'desktop') return;
    applyTreeMutation(
      replaceNode(tree.root, selected.id, (node) => {
        const nextStyles = { ...(node.styles ?? {}) };
        delete nextStyles[device];
        return { ...node, styles: nextStyles };
      })
    );
  }, [device, tree.root, selected.id, applyTreeMutation]);

  const setQueryField = useCallback((patch: Partial<BuilderQuery>) => {
    applyTreeMutation(
      replaceNode(tree.root, selected.id, (node) => {
        const merged = { ...(node.query ?? {}), ...patch };
        Object.keys(merged).forEach((k) => {
          const val = (merged as Record<string, unknown>)[k];
          if (val === undefined || val === '') delete (merged as Record<string, unknown>)[k];
        });
        return { ...node, query: Object.keys(merged).length ? merged : undefined };
      })
    );
  }, [tree.root, selected.id, applyTreeMutation]);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = widgets.filter((w) => {
      if (w.type === 'component_ref') return false;
      if (groupFilter !== 'all' && w.group !== groupFilter) return false;
      if (!q) return true;
      return w.label.toLowerCase().includes(q) || w.type.toLowerCase().includes(q) || w.group.toLowerCase().includes(q);
    });
    const map = new Map<string, WidgetDefinition[]>();
    const preferredOrder = ['store', 'commerce', 'layout', 'content', 'basic', 'form', 'navigation'];
    for (const g of preferredOrder) map.set(g, []);
    for (const w of filtered) {
      map.set(w.group, [...(map.get(w.group) ?? []), w]);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [widgets, search, groupFilter]);

  const handleSaveSelectedAsBlock = async () => {
    if (!onSaveComponent || !saveBlockName.trim()) return;
    setSavingBlock(true);
    try {
      await onSaveComponent(saveBlockName.trim(), selected);
      setSaveBlockName('');
      setShowSaveBlockPrompt(false);
    } finally {
      setSavingBlock(false);
    }
  };

  // Render an editable node on the center canvas
  const renderCanvasNode = (node: BuilderNode): React.ReactNode => {
    const renderer = WIDGET_RENDERERS[node.type] ?? (({ children: ch }) => <div>{ch}</div>);
    const isSelected = node.id === selectedId;
    const container = isContainerNode(node);
    const isDropHere = dropTarget?.targetId === node.id ? dropTarget.zone : null;
    const nodeLabel = node.id === 'root' ? 'Page Canvas' : (widgetMap.get(node.type)?.label ?? node.type);

    const renderedChildren = node.children?.map(renderCanvasNode);
    const emptyContainerHint = container && (!node.children || node.children.length === 0) ? (
      node.id === 'root' ? (
        <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-8 text-center">
          <p className="text-base font-semibold text-gray-900">Start designing your WMPC storefront page</p>
          <p className="mx-auto mt-1 max-w-lg text-xs text-gray-600">
            Drag any component or ready-made section from the left sidebar onto this canvas, or start from one of our live-catalogue layouts below.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {STARTER_PAGE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); applyStarterTemplate(tpl.id); }}
                className="rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-left text-xs shadow-sm transition hover:border-indigo-500 hover:shadow"
              >
                <span className="block font-semibold text-indigo-700">✨ {tpl.label}</span>
                <span className="mt-0.5 block max-w-[220px] text-[11px] text-gray-500">{tpl.description}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); addWidgetByClick('section'); }}
              className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              + Add Blank Section
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/70 p-5 text-center text-xs text-gray-500">
          Empty {nodeLabel.toLowerCase()} — drop components here or select and click a component on the left
        </div>
      )
    ) : null;

    return (
      <div
        key={node.id}
        role="button"
        tabIndex={0}
        aria-label={`Select ${nodeLabel}`}
        data-wb={node.id}
        data-wb-editor-node={node.id}
        style={inlineStylesFor(node, device)}
        onClick={(e) => {
          e.stopPropagation();
          // Prevent storefront links/buttons inside the canvas from navigating away during editing
          const anchor = (e.target as HTMLElement | null)?.closest('a, button[type="submit"]');
          if (anchor) e.preventDefault();
          setSelectedId(node.id);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setSelectedId(node.id);
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDragStart={(e) => {
          // Block native browser link/image drag inside canvas unless started from our drag handle
          const fromHandle = (e.target as HTMLElement | null)?.closest('[data-wb-drag-handle]');
          if (!fromHandle) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDragOver={(e) => {
          if (!dragPayloadRef.current) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = dragPayloadRef.current.kind === 'move' ? 'move' : 'copy';
          updateDropIndicator(computeDropTargetFromPoint(e.currentTarget, e.clientY));
        }}
        onDrop={(e) => {
          if (!dragPayloadRef.current) return;
          e.preventDefault();
          e.stopPropagation();
          const computed = computeDropTargetFromPoint(e.currentTarget, e.clientY) ?? dropTargetRef.current;
          if (computed) {
            executeDrop(dragPayloadRef.current, computed);
          }
          clearDragState();
        }}
        className={[
          'group/wb relative min-w-0 max-w-full rounded-lg transition-shadow',
          isSelected
            ? 'ring-2 ring-indigo-600 ring-offset-1'
            : 'hover:ring-1 hover:ring-indigo-300',
          isDropHere === 'inside' ? 'bg-indigo-50/50 ring-2 ring-dashed ring-indigo-500' : '',
        ].join(' ')}
      >
        {/* Drop-before indicator */}
        {isDropHere === 'before' && (
          <div className="pointer-events-none absolute -top-1.5 left-0 right-0 z-30 flex items-center">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
            <span className="h-0.5 flex-1 bg-indigo-600" />
            <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Drop above</span>
          </div>
        )}

        {/* Floating action bar for selected element */}
        {isSelected && node.id !== 'root' && (
          <div
            role="toolbar"
            aria-label={`${nodeLabel} actions`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="absolute -top-7 left-1 z-20 flex items-center gap-1 rounded-md bg-indigo-600 px-1.5 py-0.5 text-[11px] font-medium text-white shadow-md"
          >
            <span
              data-wb-drag-handle="true"
              draggable
              title="Drag to reorder or move into another section"
              onDragStart={(e) => {
                e.stopPropagation();
                dragPayloadRef.current = { kind: 'move', nodeId: node.id };
                e.dataTransfer.effectAllowed = 'move';
                try {
                  e.dataTransfer.setData('text/plain', node.id);
                } catch {
                  // Ignore Safari private mode restrictions
                }
              }}
              onDragEnd={clearDragState}
              onTouchStart={(e) => {
                e.stopPropagation();
                startTouchDrag({ kind: 'move', nodeId: node.id }, nodeLabel, e);
              }}
              className="cursor-grab select-none rounded px-1 hover:bg-indigo-500 active:cursor-grabbing"
            >
              ⋮⋮ {nodeLabel}
            </span>
            <button
              type="button"
              title="Select parent container"
              onClick={() => {
                const p = findParent(tree.root, node.id);
                if (p) setSelectedId(p.id);
              }}
              className="rounded px-1 hover:bg-indigo-500"
            >
              ↑ Parent
            </button>
            <button
              type="button"
              title="Move up (Alt+↑)"
              onClick={() => moveSelectedByOffset(-1)}
              className="rounded px-1 hover:bg-indigo-500"
            >
              ▲
            </button>
            <button
              type="button"
              title="Move down (Alt+↓)"
              onClick={() => moveSelectedByOffset(1)}
              className="rounded px-1 hover:bg-indigo-500"
            >
              ▼
            </button>
            <button
              type="button"
              title="Duplicate (Ctrl/Cmd+D)"
              onClick={() => duplicateNodeById(node.id)}
              className="rounded px-1 hover:bg-indigo-500"
            >
              ⧉
            </button>
            {onSaveComponent && (
              <button
                type="button"
                title="Save as reusable block"
                onClick={() => {
                  setSaveBlockName(nodeLabel);
                  setShowSaveBlockPrompt(true);
                }}
                className="rounded px-1 hover:bg-indigo-500"
              >
                ★
              </button>
            )}
            <button
              type="button"
              title="Delete (Del)"
              onClick={() => deleteNodeById(node.id)}
              className="rounded px-1 text-red-100 hover:bg-red-600 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        {/* Subtle drag handle on hover even before selecting */}
        {!isSelected && node.id !== 'root' && (
          <button
            type="button"
            data-wb-drag-handle="true"
            draggable
            title={`Drag ${nodeLabel}`}
            onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
            onDragStart={(e) => {
              e.stopPropagation();
              dragPayloadRef.current = { kind: 'move', nodeId: node.id };
              e.dataTransfer.effectAllowed = 'move';
              try { e.dataTransfer.setData('text/plain', node.id); } catch { /* noop */ }
            }}
            onDragEnd={clearDragState}
            onTouchStart={(e) => {
              e.stopPropagation();
              startTouchDrag({ kind: 'move', nodeId: node.id }, nodeLabel, e);
            }}
            className="absolute right-1.5 top-1.5 z-10 hidden cursor-grab items-center gap-1 rounded bg-gray-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover/wb:flex group-hover/wb:opacity-100"
          >
            ⋮⋮ {nodeLabel}
          </button>
        )}

        {renderer({
          node,
          data: liveData[node.id],
          children: (
            <>
              {renderedChildren}
              {emptyContainerHint}
            </>
          ),
        })}

        {/* Bottom height resize handle for supported components */}
        {isSelected && node.id !== 'root' && RESIZABLE_HEIGHT_WIDGETS.has(node.type) && (
          <div
            onPointerDown={(e) => startHeightResize(node.id, e)}
            title="Drag vertically to resize height"
            className="absolute -bottom-2 left-1/2 z-20 flex h-4 w-14 -translate-x-1/2 cursor-ns-resize items-center justify-center rounded-full border border-indigo-300 bg-white text-[10px] text-indigo-700 shadow-sm hover:bg-indigo-50"
          >
            ⋯
          </div>
        )}

        {/* Drop-after indicator */}
        {isDropHere === 'after' && (
          <div className="pointer-events-none absolute -bottom-1.5 left-0 right-0 z-30 flex items-center">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
            <span className="h-0.5 flex-1 bg-indigo-600" />
            <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Drop below</span>
          </div>
        )}
      </div>
    );
  };

  const previewDocumentPayload = useMemo(() => ({
    id: 0,
    kind: 'PAGE',
    slug: 'preview',
    title: 'Preview',
    seo: {},
    settings: {},
    tree,
    data: liveData,
    theme,
  }), [tree, liveData, theme]);

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[560px] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      {/* Editor secondary action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={history.past.length === 0}
            title="Undo (Ctrl/Cmd+Z)"
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            ↶ Undo{history.past.length > 0 ? ` (${history.past.length})` : ''}
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={history.future.length === 0}
            title="Redo (Ctrl/Cmd+Shift+Z)"
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            ↷ Redo{history.future.length > 0 ? ` (${history.future.length})` : ''}
          </button>
          <span className="mx-1 h-4 w-px bg-gray-300" />
          <button
            type="button"
            onClick={() => addWidgetByClick('section')}
            disabled={previewMode}
            className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            + Add Section
          </button>
          {selectedId !== 'root' && !previewMode && (
            <>
              <button
                type="button"
                onClick={() => duplicateNodeById(selectedId)}
                className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-gray-700 hover:bg-gray-100"
              >
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => deleteNodeById(selectedId)}
                className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-red-600 hover:bg-red-50"
              >
                Delete
              </button>
            </>
          )}
        </div>

        {/* Center: Responsive viewport switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Responsive viewport">
          {([
            { id: 'desktop', label: '🖥 Desktop', hint: '100%' },
            { id: 'tablet', label: '📱 Tablet', hint: '768px' },
            { id: 'mobile', label: '📱 Mobile', hint: '390px' },
          ] as const).map((bp) => (
            <button
              key={bp.id}
              type="button"
              onClick={() => setDevice(bp.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                device === bp.id ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {bp.label}
            </button>
          ))}
        </div>

        {/* Right: Mode toggle & status */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={`rounded-md px-3 py-1 font-medium transition ${
              previewMode
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            {previewMode ? '✎ Back to Editing' : '👁 Live Canvas Preview'}
          </button>
          <span className={`font-medium ${dirty ? 'text-amber-600' : 'text-emerald-700'}`}>
            {dirty ? '● Unsaved edits' : '✓ Saved'}
          </span>
        </div>
      </div>

      {/* Accidental deletion recovery toast banner */}
      {deletedRecovery && !previewMode && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>Removed <strong>{deletedRecovery.label}</strong> from the page.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                undo();
                setSelectedId(deletedRecovery.restoreSelectedId);
                setDeletedRecovery(null);
              }}
              className="rounded bg-amber-800 px-2.5 py-1 font-semibold text-white hover:bg-amber-900"
            >
              Undo Delete
            </button>
            <button
              type="button"
              onClick={() => setDeletedRecovery(null)}
              className="text-amber-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Save reusable block prompt */}
      {showSaveBlockPrompt && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-indigo-900">Save selected component as reusable block:</span>
            <input
              value={saveBlockName}
              onChange={(e) => setSaveBlockName(e.target.value)}
              placeholder="e.g. Store Hero Section"
              className="rounded border border-indigo-300 bg-white px-2.5 py-1 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingBlock || !saveBlockName.trim()}
              onClick={handleSaveSelectedAsBlock}
              className="rounded bg-indigo-600 px-3 py-1 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingBlock ? 'Saving…' : 'Save Block'}
            </button>
            <button type="button" onClick={() => setShowSaveBlockPrompt(false)} className="text-gray-600 hover:underline">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 3-panel body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANEL: Components, Sections, Saved Blocks, Layers */}
        {!previewMode && (
          <aside className="flex w-72 shrink-0 flex-col border-r border-gray-200 bg-white">
            <div className="grid grid-cols-4 border-b border-gray-200 bg-gray-50 p-1 text-[11px] font-medium">
              {([
                { id: 'components', label: 'Elements' },
                { id: 'sections', label: 'Sections' },
                { id: 'saved', label: `Saved (${savedComponents.length})` },
                { id: 'layers', label: `Layers` },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`rounded py-1.5 text-center transition ${
                    leftTab === t.id ? 'bg-white font-semibold text-indigo-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {leftTab === 'components' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="space-y-2 border-b border-gray-100 p-2.5">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search storefront components…"
                    aria-label="Search components"
                    className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex flex-wrap gap-1">
                    {['all', 'store', 'commerce', 'layout', 'content', 'basic', 'form', 'navigation'].map((grp) => (
                      <button
                        key={grp}
                        type="button"
                        onClick={() => setGroupFilter(grp)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
                          groupFilter === grp ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {grp}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
                  {groups.map(([group, list]) => (
                    <div key={group}>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{group}</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {list.map((widget) => (
                          <div
                            key={widget.type}
                            draggable
                            role="button"
                            tabIndex={0}
                            title={`Drag onto canvas or click to insert ${widget.label}`}
                            onDragStart={(e) => {
                              dragPayloadRef.current = { kind: 'widget', widgetType: widget.type };
                              e.dataTransfer.effectAllowed = 'copy';
                              try {
                                e.dataTransfer.setData('application/x-wmpc-builder', JSON.stringify({ kind: 'widget', widgetType: widget.type }));
                                e.dataTransfer.setData('text/plain', widget.type);
                              } catch { /* noop */ }
                            }}
                            onDragEnd={clearDragState}
                            onTouchStart={(e) => startTouchDrag({ kind: 'widget', widgetType: widget.type }, widget.label, e)}
                            onClick={() => addWidgetByClick(widget.type)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                addWidgetByClick(widget.type);
                              }
                            }}
                            className="flex cursor-grab flex-col items-start gap-1 rounded-lg border border-gray-200 bg-white p-2 text-left text-xs transition hover:border-indigo-400 hover:bg-indigo-50/40 active:cursor-grabbing"
                          >
                            <span className="text-base leading-none">{widget.icon}</span>
                            <span className="line-clamp-1 font-medium text-gray-800">{widget.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {groups.length === 0 && (
                    <p className="py-6 text-center text-xs text-gray-400">No components match “{search}”.</p>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'sections' && (
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                <p className="text-[11px] text-gray-500">
                  Drag any pre-built storefront section onto the canvas or click to add it. Dynamic sections pull directly from your WMPC catalogue.
                </p>
                <div className="space-y-2">
                  {SECTION_PRESETS.map((preset) => (
                    <div
                      key={preset.id}
                      draggable
                      onDragStart={(e) => {
                        dragPayloadRef.current = { kind: 'preset', presetId: preset.id };
                        e.dataTransfer.effectAllowed = 'copy';
                        try { e.dataTransfer.setData('text/plain', preset.id); } catch { /* noop */ }
                      }}
                      onDragEnd={clearDragState}
                      onTouchStart={(e) => startTouchDrag({ kind: 'preset', presetId: preset.id }, preset.label, e)}
                      className="cursor-grab rounded-xl border border-gray-200 bg-gray-50/60 p-3 transition hover:border-indigo-400 hover:bg-indigo-50/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-gray-900">{preset.label}</p>
                        <button
                          type="button"
                          onClick={() => addPresetByClick(preset.id)}
                          className="shrink-0 rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-700"
                        >
                          + Insert
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-gray-500">{preset.description}</p>
                    </div>
                  ))}
                </div>

                <div className="border-t border-gray-200 pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Full Page Starters</p>
                  <div className="space-y-2">
                    {STARTER_PAGE_TEMPLATES.map((tpl) => (
                      <div key={tpl.id} className="rounded-xl border border-gray-200 p-3">
                        <p className="text-xs font-semibold text-gray-900">{tpl.label}</p>
                        <p className="mt-0.5 text-[11px] text-gray-500">{tpl.description}</p>
                        <button
                          type="button"
                          onClick={() => applyStarterTemplate(tpl.id)}
                          className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          Apply Starter Layout
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {leftTab === 'saved' && (
              <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                <div className="rounded-lg bg-gray-50 p-2.5 text-[11px] text-gray-600">
                  Select any section or component on the canvas and click <strong>★</strong> in its toolbar to save it as a reusable storefront block.
                </div>
                {savedComponents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-400">No saved blocks yet.</p>
                ) : (
                  savedComponents.map((comp) => (
                    <div
                      key={comp.id}
                      draggable
                      onDragStart={(e) => {
                        dragPayloadRef.current = { kind: 'saved', componentId: comp.id };
                        e.dataTransfer.effectAllowed = 'copy';
                        try { e.dataTransfer.setData('text/plain', String(comp.id)); } catch { /* noop */ }
                      }}
                      onDragEnd={clearDragState}
                      className="rounded-xl border border-gray-200 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold text-gray-900">{comp.name}</span>
                        {comp.is_shared && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">Shared</span>}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => insertSavedBlock(comp, false)}
                          className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-700"
                        >
                          + Insert Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => insertSavedBlock(comp, true)}
                          className="rounded border border-gray-300 px-2 py-0.5 text-[11px] text-gray-700 hover:bg-gray-50"
                        >
                          Link Block
                        </button>
                        {!comp.is_shared && onDeleteComponent && (
                          <button
                            type="button"
                            onClick={() => onDeleteComponent(comp.id)}
                            className="ml-auto text-[11px] text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {leftTab === 'layers' && (
              <div className="flex-1 overflow-y-auto p-2.5">
                <div className="mb-2 flex items-center justify-between text-[11px] text-gray-500">
                  <span>Document Structure</span>
                  <span>{totalNodeCount} nodes</span>
                </div>
                <LayerOutline
                  node={tree.root}
                  selectedId={selectedId}
                  widgetMap={widgetMap}
                  onSelect={setSelectedId}
                  onMoveUp={(id) => applyTreeMutation(moveSibling(tree.root, id, -1), id)}
                  onMoveDown={(id) => applyTreeMutation(moveSibling(tree.root, id, 1), id)}
                  onDelete={deleteNodeById}
                />
              </div>
            )}
          </aside>
        )}

        {/* CENTER PANEL: Editable Storefront Canvas or Live Preview */}
        <main className="flex-1 overflow-y-auto bg-slate-100">
          <div
            role="presentation"
            className="min-h-full p-4 sm:p-6"
            onClick={() => { if (!previewMode) setSelectedId('root'); }}
          >
            <div
              style={{ width: DEVICE_WIDTH[device], maxWidth: '100%' }}
              data-wb-viewport={device}
              className={`mx-auto min-h-full overflow-x-hidden rounded-2xl bg-white shadow-sm transition-[width] duration-200 ${
                previewMode ? 'p-0' : 'p-3 sm:p-5'
              }`}
            >
              {previewMode ? (
                <BuilderRenderer document={previewDocumentPayload} scopeId="wb-editor-live-preview" viewport={device} />
              ) : (
                renderCanvasNode(tree.root)
              )}
            </div>
          </div>
        </main>

        {/* RIGHT PANEL: Component & Data Inspector */}
        {!previewMode && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-gray-200 bg-white">
            <div className="border-b border-gray-200 bg-gray-50 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-gray-900">
                    {selected.id === 'root' ? 'Page Root Container' : (definition?.label ?? selected.type)}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Editing <span className="font-medium capitalize text-indigo-700">{device}</span> view
                  </p>
                </div>
                {device !== 'desktop' && selected.styles?.[device] && Object.keys(selected.styles[device]!).length > 0 && (
                  <button
                    type="button"
                    onClick={clearBreakpointStyles}
                    className="rounded border border-gray-300 bg-white px-2 py-0.5 text-[10px] text-gray-600 hover:bg-gray-100"
                  >
                    Reset {device}
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {STYLE_TABS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setTab(name)}
                    className={`rounded px-2 py-1 text-[11px] capitalize transition ${
                      tab === name ? 'bg-indigo-600 font-medium text-white' : 'text-gray-600 hover:bg-gray-200/70'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
              {tab === 'content' && (
                <ContentInspector
                  node={selected}
                  definition={definition}
                  catalog={catalog}
                  setProp={setProp}
                  setQueryField={setQueryField}
                  onOpenMedia={(propName) => setMediaTarget(propName)}
                />
              )}

              {tab === 'layout' && (
                <StyleInspectorGroup
                  styles={selected.styles?.[device] ?? {}}
                  setStyle={setStyle}
                  fields={[
                    ['display', 'Display', ['block', 'flex', 'grid', 'inline-flex', 'none']],
                    ['flexDirection', 'Flex Direction', ['row', 'column', 'row-reverse', 'column-reverse']],
                    ['flexWrap', 'Flex Wrap', ['nowrap', 'wrap']],
                    ['justifyContent', 'Justify', ['flex-start', 'center', 'flex-end', 'space-between', 'space-around']],
                    ['alignItems', 'Align Items', ['stretch', 'flex-start', 'center', 'flex-end']],
                    ['gridTemplateColumns', 'Grid Columns (e.g. repeat(3, minmax(0,1fr)))'],
                    ['gap', 'Gap (e.g. 16px)'],
                    ['width', 'Width (e.g. 100%)'],
                    ['maxWidth', 'Max Width (e.g. 1200px)'],
                    ['minHeight', 'Min Height (e.g. 240px)'],
                  ]}
                />
              )}

              {tab === 'typography' && (
                <StyleInspectorGroup
                  styles={selected.styles?.[device] ?? {}}
                  setStyle={setStyle}
                  fields={[
                    ['fontSize', 'Font Size (e.g. 18px)'],
                    ['fontWeight', 'Font Weight', ['400', '500', '600', '700', '800']],
                    ['lineHeight', 'Line Height (e.g. 1.5)'],
                    ['letterSpacing', 'Letter Spacing'],
                    ['color', 'Text Color', undefined, 'color'],
                    ['textAlign', 'Text Align', ['left', 'center', 'right', 'justify']],
                  ]}
                />
              )}

              {tab === 'background' && (
                <StyleInspectorGroup
                  styles={selected.styles?.[device] ?? {}}
                  setStyle={setStyle}
                  fields={[
                    ['backgroundColor', 'Background Color', undefined, 'color'],
                    ['backgroundImage', 'Background Image (url(...) or gradient)'],
                    ['backgroundSize', 'Background Size', ['cover', 'contain', 'auto']],
                    ['backgroundPosition', 'Background Position', ['center', 'top', 'bottom', 'left', 'right']],
                    ['borderRadius', 'Corner Radius (e.g. 16px)'],
                    ['borderWidth', 'Border Width (e.g. 1px)'],
                    ['borderStyle', 'Border Style', ['none', 'solid', 'dashed', 'dotted']],
                    ['borderColor', 'Border Color', undefined, 'color'],
                    ['boxShadow', 'Shadow', ['none', '0 1px 3px rgba(0,0,0,0.08)', '0 8px 24px rgba(15,23,42,0.10)', '0 16px 40px rgba(15,23,42,0.16)']],
                    ['opacity', 'Opacity (0 to 1)'],
                  ]}
                />
              )}

              {tab === 'spacing' && (
                <StyleInspectorGroup
                  styles={selected.styles?.[device] ?? {}}
                  setStyle={setStyle}
                  fields={[
                    ['padding', 'Padding (all sides, e.g. 24px)'],
                    ['paddingTop', 'Padding Top'],
                    ['paddingRight', 'Padding Right'],
                    ['paddingBottom', 'Padding Bottom'],
                    ['paddingLeft', 'Padding Left'],
                    ['margin', 'Margin (all sides)'],
                    ['marginTop', 'Margin Top'],
                    ['marginBottom', 'Margin Bottom'],
                  ]}
                />
              )}

              {tab === 'animation' && (
                <div className="space-y-3">
                  <InspectorSelect
                    label="Entrance Effect"
                    value={selected.animation?.effect ?? 'none'}
                    options={['none', 'fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'bounce', 'rotate']}
                    onChange={(value) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, animation: { ...(n.animation ?? {}), effect: value as never } })))}
                  />
                  <InspectorInput
                    label="Duration (ms)"
                    type="number"
                    value={String(selected.animation?.duration ?? 400)}
                    onChange={(value) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, animation: { ...(n.animation ?? {}), duration: Number(value) || 400 } })))}
                  />
                  <InspectorSelect
                    label="Hover Interaction"
                    value={selected.animation?.hover ?? 'none'}
                    options={['none', 'lift', 'scale', 'glow']}
                    onChange={(value) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, animation: { ...(n.animation ?? {}), hover: value as never } })))}
                  />
                </div>
              )}

              {tab === 'visibility' && (
                <VisibilityInspector
                  conditions={selected.conditions ?? []}
                  onChange={(conditions) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, conditions })))}
                />
              )}

              {tab === 'advanced' && (
                <div className="space-y-3">
                  <InspectorInput
                    label="CSS Class Names"
                    value={selected.className ?? ''}
                    onChange={(value) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, className: value })))}
                  />
                  {canWriteCode ? (
                    <label className="block space-y-1">
                      <span className="font-medium text-gray-700">Scoped Custom CSS (&amp; = this element)</span>
                      <textarea
                        value={selected.customCss ?? ''}
                        onChange={(e) => applyTreeMutation(replaceNode(tree.root, selected.id, (n) => ({ ...n, customCss: e.target.value })))}
                        placeholder="& { border: 1px solid #e5e7eb; }"
                        className="h-28 w-full rounded-lg border border-gray-300 p-2 font-mono text-xs"
                      />
                    </label>
                  ) : (
                    <p className="rounded-lg bg-gray-50 p-2.5 text-[11px] text-gray-500">
                      Custom CSS is restricted to platform developers. All visual spacing, colour, border, and layout controls are available in the tabs above.
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Floating ghost pill during touch drag */}
      {touchGhostLabel && (
        <div
          style={{ left: touchGhostLabel.x + 12, top: touchGhostLabel.y - 16 }}
          className="pointer-events-none fixed z-50 rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white shadow-lg"
        >
          Moving: {touchGhostLabel.label}
        </div>
      )}

      <MediaPicker
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        onSelect={(asset: MediaAsset) => {
          if (!mediaTarget) return;
          if (mediaTarget === '__gallery_append__') {
            const existing = Array.isArray(selected.props?.images)
              ? (selected.props?.images as Array<{ src?: string; alt?: string }>)
              : [];
            setProp('images', [...existing, { src: asset.url, alt: asset.alt ?? asset.filename }]);
          } else {
            setProp(mediaTarget, asset.url);
            if (asset.alt && definition?.props.includes('alt') && !selected.props?.alt) {
              setProp('alt', asset.alt);
            }
          }
          setMediaTarget(null);
        }}
      />
    </div>
  );
}

// ---- Subcomponents --------------------------------------------------------

function LayerOutline({
  node,
  selectedId,
  widgetMap,
  onSelect,
  onMoveUp,
  onMoveDown,
  onDelete,
  depth = 0,
}: {
  node: BuilderNode;
  selectedId: string;
  widgetMap: Map<string, WidgetDefinition>;
  onSelect: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onDelete: (id: string) => void;
  depth?: number;
}) {
  const label = node.id === 'root' ? 'Page Root' : (widgetMap.get(node.type)?.label ?? node.type);
  const icon = node.id === 'root' ? '📄' : (widgetMap.get(node.type)?.icon ?? '•');
  return (
    <div>
      <div
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
        className={`group flex items-center justify-between rounded-md py-1 pr-1.5 text-xs ${
          node.id === selectedId ? 'bg-indigo-50 font-semibold text-indigo-700' : 'text-gray-700 hover:bg-gray-100'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
        >
          <span className="shrink-0 text-[11px]">{icon}</span>
          <span className="truncate">{label}</span>
        </button>
        {node.id !== 'root' && (
          <span className="hidden items-center gap-0.5 group-hover:inline-flex">
            <button type="button" title="Move up" onClick={() => onMoveUp(node.id)} className="rounded px-1 text-[10px] hover:bg-gray-200">▲</button>
            <button type="button" title="Move down" onClick={() => onMoveDown(node.id)} className="rounded px-1 text-[10px] hover:bg-gray-200">▼</button>
            <button type="button" title="Delete" onClick={() => onDelete(node.id)} className="rounded px-1 text-[10px] text-red-600 hover:bg-red-50">✕</button>
          </span>
        )}
      </div>
      {node.children?.map((child) => (
        <LayerOutline
          key={child.id}
          node={child}
          selectedId={selectedId}
          widgetMap={widgetMap}
          onSelect={onSelect}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onDelete={onDelete}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}

function ContentInspector({
  node,
  definition,
  catalog,
  setProp,
  setQueryField,
  onOpenMedia,
}: {
  node: BuilderNode;
  definition?: WidgetDefinition;
  catalog?: BuilderCatalog | null;
  setProp: (name: string, value: unknown) => void;
  setQueryField: (patch: Partial<BuilderQuery>) => void;
  onOpenMedia: (propName: string) => void;
}) {
  if (!definition) return <p className="text-gray-400">Select a component to edit its content.</p>;

  return (
    <div className="space-y-3.5">
      {/* Live WMPC catalogue pickers for dynamic commerce & navigation widgets */}
      {node.type === 'product' && (
        <label className="block space-y-1">
          <span className="font-semibold text-gray-800">Select WMPC Product</span>
          <select
            value={String(node.props?.productId ?? '')}
            onChange={(e) => setProp('productId', e.target.value ? Number(e.target.value) : undefined)}
            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">Choose a published product…</option>
            {(catalog?.products ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.currency} {Number(p.price).toLocaleString()})
              </option>
            ))}
          </select>
          {catalog && catalog.products.length === 0 && (
            <p className="text-[11px] text-amber-700">You have no published products yet. Publish products in Vendor Catalogue to feature them here.</p>
          )}
        </label>
      )}

      {node.type === 'collection' && (
        <label className="block space-y-1">
          <span className="font-semibold text-gray-800">Select Product Collection</span>
          <select
            value={String(node.props?.collectionId ?? '')}
            onChange={(e) => setProp('collectionId', e.target.value ? Number(e.target.value) : undefined)}
            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All store products</option>
            {(catalog?.collections ?? []).map((col) => (
              <option key={col.id} value={col.id}>{col.name}</option>
            ))}
          </select>
        </label>
      )}

      {(node.type === 'navigation' || node.type === 'mega_menu') && (
        <label className="block space-y-1">
          <span className="font-semibold text-gray-800">Menu Document</span>
          <select
            value={String(node.props?.menuId ?? '')}
            onChange={(e) => setProp('menuId', e.target.value ? Number(e.target.value) : undefined)}
            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">Inline child links</option>
            {(catalog?.menus ?? []).map((menu) => (
              <option key={menu.id} value={menu.id}>{menu.title} ({menu.status})</option>
            ))}
          </select>
        </label>
      )}

      {/* Gallery visual list editor */}
      {node.type === 'gallery' && (
        <div className="space-y-2 rounded-lg border border-gray-200 p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-gray-800">Gallery Images</span>
            <button
              type="button"
              onClick={() => onOpenMedia('__gallery_append__')}
              className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-700"
            >
              + Media Library
            </button>
          </div>
          {((node.props?.images as Array<{ src?: string; alt?: string }>) ?? []).map((img, idx, arr) => (
            <div key={idx} className="space-y-1 rounded border border-gray-200 bg-gray-50 p-2">
              <div className="flex items-center gap-1">
                <input
                  value={img.src ?? ''}
                  onChange={(e) => {
                    const next = [...arr];
                    next[idx] = { ...next[idx], src: e.target.value };
                    setProp('images', next);
                  }}
                  placeholder="https://... or /uploads/..."
                  className="flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => setProp('images', arr.filter((_, i) => i !== idx))}
                  className="rounded px-1.5 py-0.5 text-red-600 hover:bg-red-50"
                >
                  ✕
                </button>
              </div>
              <input
                value={img.alt ?? ''}
                onChange={(e) => {
                  const next = [...arr];
                  next[idx] = { ...next[idx], alt: e.target.value };
                  setProp('images', next);
                }}
                placeholder="Alt description"
                className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-[11px]"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const curr = Array.isArray(node.props?.images) ? (node.props?.images as unknown[]) : [];
              setProp('images', [...curr, { src: '', alt: '' }]);
            }}
            className="w-full rounded border border-dashed border-gray-300 py-1 text-[11px] text-gray-600 hover:bg-gray-50"
          >
            + Add Image URL Row
          </button>
        </div>
      )}

      {/* Social links editor */}
      {node.type === 'social_links' && (
        <div className="space-y-2 rounded-lg border border-gray-200 p-2.5">
          <span className="font-semibold text-gray-800">Social Profiles</span>
          {((node.props?.links as Array<{ label?: string; href?: string; icon?: string }>) ?? []).map((entry, idx, arr) => (
            <div key={idx} className="space-y-1 rounded border border-gray-200 bg-gray-50 p-2">
              <div className="flex gap-1">
                <input
                  value={entry.icon ?? ''}
                  onChange={(e) => {
                    const next = [...arr];
                    next[idx] = { ...next[idx], icon: e.target.value };
                    setProp('links', next);
                  }}
                  placeholder="🌐"
                  className="w-10 rounded border border-gray-300 bg-white px-1.5 py-1 text-center text-[11px]"
                />
                <input
                  value={entry.label ?? ''}
                  onChange={(e) => {
                    const next = [...arr];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setProp('links', next);
                  }}
                  placeholder="Platform (e.g. Instagram)"
                  className="flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => setProp('links', arr.filter((_, i) => i !== idx))}
                  className="px-1 text-red-600"
                >
                  ✕
                </button>
              </div>
              <input
                value={entry.href ?? ''}
                onChange={(e) => {
                  const next = [...arr];
                  next[idx] = { ...next[idx], href: e.target.value };
                  setProp('links', next);
                }}
                placeholder="https://..."
                className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-[11px]"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const curr = Array.isArray(node.props?.links) ? (node.props?.links as unknown[]) : [];
              setProp('links', [...curr, { label: 'Website', href: 'https://', icon: '🌐' }]);
            }}
            className="w-full rounded border border-dashed border-gray-300 py-1 text-[11px] text-gray-600 hover:bg-gray-50"
          >
            + Add Social Link
          </button>
        </div>
      )}

      {/* FAQ / Accordion editor */}
      {(node.type === 'faq' || node.type === 'accordion') && (
        <div className="space-y-2 rounded-lg border border-gray-200 p-2.5">
          <span className="font-semibold text-gray-800">Questions &amp; Answers</span>
          {((node.props?.items as Array<{ question?: string; answer?: string }>) ?? []).map((item, idx, arr) => (
            <div key={idx} className="space-y-1 rounded border border-gray-200 bg-gray-50 p-2">
              <div className="flex items-center justify-between gap-1">
                <input
                  value={item.question ?? ''}
                  onChange={(e) => {
                    const next = [...arr];
                    next[idx] = { ...next[idx], question: e.target.value };
                    setProp('items', next);
                  }}
                  placeholder="Question"
                  className="flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium"
                />
                <button type="button" onClick={() => setProp('items', arr.filter((_, i) => i !== idx))} className="px-1 text-red-600">✕</button>
              </div>
              <textarea
                value={item.answer ?? ''}
                onChange={(e) => {
                  const next = [...arr];
                  next[idx] = { ...next[idx], answer: e.target.value };
                  setProp('items', next);
                }}
                placeholder="Answer"
                className="h-16 w-full rounded border border-gray-300 bg-white p-2 text-[11px]"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const curr = Array.isArray(node.props?.items) ? (node.props?.items as unknown[]) : [];
              setProp('items', [...curr, { question: 'New question', answer: 'Answer details' }]);
            }}
            className="w-full rounded border border-dashed border-gray-300 py-1 text-[11px] text-gray-600 hover:bg-gray-50"
          >
            + Add Question
          </button>
        </div>
      )}

      {/* Standard widget props */}
      {definition.props.map((propName) => {
        if (
          (node.type === 'product' && propName === 'productId') ||
          (node.type === 'collection' && propName === 'collectionId') ||
          ((node.type === 'navigation' || node.type === 'mega_menu') && propName === 'menuId') ||
          (node.type === 'gallery' && propName === 'images') ||
          (node.type === 'social_links' && propName === 'links') ||
          ((node.type === 'faq' || node.type === 'accordion') && propName === 'items')
        ) {
          return null;
        }
        return (
          <PropField
            key={propName}
            name={propName}
            value={node.props?.[propName]}
            onChange={(val) => setProp(propName, val)}
            onPickMedia={MEDIA_PROPS.has(propName) ? () => onOpenMedia(propName) : undefined}
          />
        );
      })}

      {/* Form Designer */}
      {node.type === 'form' && (
        <div className="border-t border-gray-200 pt-3">
          <FormDesigner
            formId={node.props?.formId as number | string | undefined}
            onSelect={(form) => setProp('formId', form.id)}
          />
        </div>
      )}

      {/* Dynamic WMPC Catalogue Query Filter */}
      {definition.queryable && (
        <div className="space-y-2.5 border-t border-gray-200 pt-3">
          <p className="font-semibold text-gray-900">WMPC Catalogue Data Filter</p>
          {node.type === 'loop' && (
            <InspectorSelect
              label="Dataset Source"
              value={String(node.props?.source ?? node.query?.source ?? 'products')}
              options={['products', 'services', 'categories', 'collections', 'stores', 'reviews', 'blog']}
              onChange={(val) => {
                setProp('source', val);
                setQueryField({ source: val as BuilderQuery['source'] });
              }}
            />
          )}
          <label className="block space-y-1">
            <span className="text-gray-600">Filter by Category</span>
            <select
              value={String(node.query?.categoryId ?? '')}
              onChange={(e) => setQueryField({ categoryId: e.target.value ? Number(e.target.value) : undefined })}
              className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">All Categories</option>
              {(catalog?.categories ?? []).map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-gray-600">Filter by Collection</span>
            <select
              value={String(node.query?.collectionId ?? '')}
              onChange={(e) => setQueryField({ collectionId: e.target.value ? Number(e.target.value) : undefined })}
              className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">Any Collection</option>
              {(catalog?.collections ?? []).map((col) => (
                <option key={col.id} value={col.id}>{col.name}</option>
              ))}
            </select>
          </label>
          <InspectorSelect
            label="Sort Order"
            value={node.query?.sort ?? 'newest'}
            options={['newest', 'popularity', 'sales', 'rating', 'price_asc', 'price_desc', 'name']}
            onChange={(val) => setQueryField({ sort: val as BuilderQuery['sort'] })}
          />
          <InspectorInput
            label="Max Items (1–48)"
            type="number"
            value={String(node.query?.limit ?? node.props?.limit ?? 8)}
            onChange={(val) => {
              const limit = Math.min(48, Math.max(1, Number(val) || 8));
              setQueryField({ limit });
              if (definition.props.includes('limit')) setProp('limit', limit);
            }}
          />
          <InspectorInput
            label="Search Keyword"
            value={node.query?.search ?? ''}
            onChange={(val) => setQueryField({ search: val || undefined })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(node.query?.inStockOnly)}
              onChange={(e) => setQueryField({ inStockOnly: e.target.checked || undefined })}
            />
            <span className="text-gray-700">In-stock items only</span>
          </label>
        </div>
      )}
    </div>
  );
}

const BOOLEAN_PROPS = new Set([
  'reverse', 'autoplay', 'loop', 'muted', 'controls', 'showPrice', 'showRating', 'showAddToCart',
  'showArrows', 'collapsible', 'showCompareAt', 'showDiscount', 'thumbnails', 'zoom', 'collapsed',
  'showQuantity', 'showCount', 'showForm', 'fullWidth', 'iconOnly', 'showSummary', 'showFollow',
  'multiple', 'overlay', 'showIcons', 'showName', 'dismissible', 'showBanner', 'showLogo',
  'showDescription', 'showVerified', 'showContact', 'showDuration', 'showDeliveryMode',
  'showEmail', 'showPhone', 'showChat', 'showLocation', 'showProductsLink',
]);

const NUMERIC_PROPS = new Set([
  'columns', 'gap', 'height', 'thickness', 'level', 'width', 'size', 'slidesPerView', 'limit',
  'pageSize', 'lowStockThreshold', 'min', 'max', 'truncate', 'interval', 'perView', 'minHeight',
]);

const SELECT_PROP_OPTIONS: Record<string, string[]> = {
  align: ['left', 'center', 'right'],
  variant: ['primary', 'secondary', 'outline', 'dark'],
  size: ['sm', 'md', 'lg'],
  objectFit: ['cover', 'contain', 'fill', 'scale-down'],
  orientation: ['horizontal', 'vertical'],
  style: ['solid', 'dashed', 'dotted'],
  loading: ['lazy', 'eager'],
};

function PropField({
  name,
  value,
  onChange,
  onPickMedia,
}: {
  name: string;
  value: unknown;
  onChange: (val: unknown) => void;
  onPickMedia?: () => void;
}) {
  const friendlyLabel = name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

  if (BOOLEAN_PROPS.has(name)) {
    return (
      <label className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50/70 px-2.5 py-1.5">
        <span className="text-gray-700">{friendlyLabel}</span>
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      </label>
    );
  }

  if (SELECT_PROP_OPTIONS[name]) {
    return (
      <InspectorSelect
        label={friendlyLabel}
        value={String(value ?? SELECT_PROP_OPTIONS[name][0])}
        options={SELECT_PROP_OPTIONS[name]}
        onChange={onChange}
      />
    );
  }

  if (NUMERIC_PROPS.has(name)) {
    return (
      <InspectorInput
        label={friendlyLabel}
        type="number"
        value={value === undefined ? '' : String(value)}
        onChange={(v) => onChange(v === '' ? undefined : Number(v))}
      />
    );
  }

  if (name === 'html') {
    return (
      <label className="block space-y-1">
        <span className="font-medium text-gray-700">Rich Text Content (sanitized HTML)</span>
        <div className="flex flex-wrap gap-1 pb-1">
          {[
            { label: 'B', snippet: '<strong>Bold</strong>' },
            { label: 'I', snippet: '<em>Italic</em>' },
            { label: 'H3', snippet: '<h3>Heading</h3>' },
            { label: 'List', snippet: '<ul><li>Item one</li><li>Item two</li></ul>' },
            { label: 'Link', snippet: '<a href="/products">Shop now</a>' },
          ].map((tool) => (
            <button
              key={tool.label}
              type="button"
              onClick={() => onChange(`${String(value ?? '')}${tool.snippet}`)}
              className="rounded border border-gray-300 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100"
            >
              + {tool.label}
            </button>
          ))}
        </div>
        <textarea
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="h-28 w-full rounded-lg border border-gray-300 p-2 font-mono text-xs"
        />
      </label>
    );
  }

  if (name === 'text' || name === 'body' || name === 'subheading' || name === 'description') {
    return (
      <label className="block space-y-1">
        <span className="font-medium text-gray-700">{friendlyLabel}</span>
        <textarea
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="h-20 w-full rounded-lg border border-gray-300 p-2 text-xs"
        />
      </label>
    );
  }

  if (typeof value === 'object' && value !== null) {
    return (
      <label className="block space-y-1">
        <span className="font-medium text-gray-700">{friendlyLabel} (JSON)</span>
        <textarea
          defaultValue={JSON.stringify(value, null, 2)}
          onBlur={(e) => {
            try { onChange(JSON.parse(e.target.value)); } catch { /* preserve valid JSON */ }
          }}
          className="h-24 w-full rounded-lg border border-gray-300 p-2 font-mono text-[11px]"
        />
      </label>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="font-medium text-gray-700">{friendlyLabel}</span>
        {onPickMedia && (
          <button
            type="button"
            onClick={onPickMedia}
            className="text-[11px] font-medium text-indigo-600 hover:underline"
          >
            Browse Media
          </button>
        )}
      </div>
      <input
        type={name === 'color' ? 'color' : 'text'}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}

function StyleInspectorGroup({
  styles,
  setStyle,
  fields,
}: {
  styles: Record<string, string | number>;
  setStyle: (prop: string, value: string) => void;
  fields: Array<[string, string, string[]?, 'color'?]>;
}) {
  return (
    <div className="space-y-2.5">
      {fields.map(([prop, label, options, kind]) =>
        options ? (
          <InspectorSelect
            key={prop}
            label={label}
            value={String(styles[prop] ?? '')}
            options={['', ...options]}
            onChange={(val) => setStyle(prop, val)}
          />
        ) : kind === 'color' ? (
          <div key={prop} className="space-y-1">
            <span className="text-gray-600">{label}</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(String(styles[prop] ?? '')) ? String(styles[prop]) : '#111827'}
                onChange={(e) => setStyle(prop, e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-gray-300 bg-white p-0.5"
              />
              <input
                type="text"
                value={String(styles[prop] ?? '')}
                placeholder="inherit or #hex"
                onChange={(e) => setStyle(prop, e.target.value)}
                className="flex-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs"
              />
            </div>
          </div>
        ) : (
          <InspectorInput
            key={prop}
            label={label}
            value={String(styles[prop] ?? '')}
            onChange={(val) => setStyle(prop, val)}
          />
        )
      )}
    </div>
  );
}

function InspectorInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-gray-600">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
      />
    </label>
  );
}

function InspectorSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-gray-600">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt || '— default —'}</option>
        ))}
      </select>
    </label>
  );
}

function VisibilityInspector({
  conditions,
  onChange,
}: {
  conditions: BuilderNode['conditions'] & object;
  onChange: (next: NonNullable<BuilderNode['conditions']>) => void;
}) {
  const list = conditions ?? [];
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-gray-500">Show this component only when all rules below match.</p>
      {list.map((cond, index) => (
        <div key={index} className="flex items-center gap-1">
          <select
            value={cond.type}
            onChange={(e) => onChange(list.map((c, i) => (i === index ? { ...c, type: e.target.value } : c)))}
            className="rounded border border-gray-300 px-1.5 py-1 text-[11px]"
          >
            {['auth', 'guest', 'role', 'device', 'country'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input
            value={String(cond.value ?? '')}
            placeholder="value"
            onChange={(e) => onChange(list.map((c, i) => (i === index ? { ...c, value: e.target.value } : c)))}
            className="w-full rounded border border-gray-300 px-2 py-1 text-[11px]"
          />
          <button type="button" onClick={() => onChange(list.filter((_, i) => i !== index))} className="px-1 text-red-600">✕</button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...list, { type: 'device', operator: 'is', value: 'mobile' }])}
        className="rounded border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50"
      >
        + Add Visibility Rule
      </button>
    </div>
  );
}
