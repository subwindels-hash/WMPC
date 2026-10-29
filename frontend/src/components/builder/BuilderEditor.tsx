'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BuilderNode, BuilderTree, Breakpoint, WidgetDefinition } from '@/lib/builder/types';
import {
  duplicateNode, emptyTree, findNode, findParent, insertNode, moveNode, newNodeId, removeNode, replaceNode,
} from '@/lib/builder/types';
import { inlineStylesFor } from '@/lib/builder/styles';
import { WIDGET_RENDERERS } from './widgets';
import MediaPicker, { type MediaAsset } from './MediaPicker';
import FormDesigner from './FormDesigner';

// ============================================================
// The visual editor (spec §2).
//
//   ┌───────────┬──────────────────────────┬──────────────┐
//   │ widgets   │  live canvas             │ inspector    │
//   │ + layers  │  (drag, drop, reorder)   │ content/…    │
//   └───────────┴──────────────────────────┴──────────────┘
//
// State model: ONE immutable tree in React state, with an undo/redo stack of
// snapshots. Every mutation is a pure transform from lib/builder/types, which
// is why the tree operations are unit-testable and the editor code stays thin.
// ============================================================

type HistoryState = { past: BuilderTree[]; present: BuilderTree; future: BuilderTree[] };

const DEVICE_WIDTH: Record<Breakpoint, string> = { desktop: '100%', tablet: '834px', mobile: '390px' };

const STYLE_TABS = ['content', 'layout', 'typography', 'background', 'spacing', 'animation', 'visibility', 'advanced'] as const;
type StyleTab = (typeof STYLE_TABS)[number];

export interface EditorProps {
  initialTree: BuilderTree;
  widgets: WidgetDefinition[];
  dirty: boolean;
  onChange: (tree: BuilderTree) => void;
  canWriteCode?: boolean;
}

export default function BuilderEditor({ initialTree, widgets, onChange, canWriteCode = false }: EditorProps) {
  const [history, setHistory] = useState<HistoryState>({ past: [], present: initialTree ?? emptyTree(), future: [] });
  const [selectedId, setSelectedId] = useState<string>('root');
  const [device, setDevice] = useState<Breakpoint>('desktop');
  const [tab, setTab] = useState<StyleTab>('content');
  const [search, setSearch] = useState('');
  const dragType = useRef<string | null>(null);
  const dragNodeId = useRef<string | null>(null);
  // Which prop the media picker should write into when an asset is chosen.
  const [mediaTarget, setMediaTarget] = useState<string | null>(null);

  const tree = history.present;
  const selected = useMemo(() => findNode(tree.root, selectedId) ?? tree.root, [tree, selectedId]);
  const definition = widgets.find((widget) => widget.type === selected.type);

  const commit = useCallback((root: BuilderNode) => {
    setHistory((current) => ({
      past: [...current.past, current.present].slice(-50),
      present: { version: 1, root },
      future: [],
    }));
  }, []);

  useEffect(() => { onChange(tree); }, [tree, onChange]);

  const undo = useCallback(() => {
    setHistory((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return { past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future].slice(0, 50) };
    });
  }, []);
  const redo = useCallback(() => {
    setHistory((current) => {
      if (current.future.length === 0) return current;
      const [next, ...rest] = current.future;
      return { past: [...current.past, current.present], present: next, future: rest };
    });
  }, []);

  // Keyboard: ⌘/Ctrl+Z undo, ⇧⌘Z redo, ⌘D duplicate, Delete removes.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (meta && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      else if (meta && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateSelected(); }
      else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId !== 'root') { event.preventDefault(); deleteSelected(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, redo, selectedId, tree]);

  function addWidget(type: string, parentId = selectedId, index?: number) {
    const widget = widgets.find((entry: WidgetDefinition) => entry.type === type);
    if (!widget) return;
    const parent = findNode(tree.root, parentId);
    // Dropping onto a leaf widget targets its parent instead of failing.
    const target = parent && widgets.find((entry) => entry.type === parent.type)?.container
      ? parent
      : findParent(tree.root, parentId) ?? tree.root;
    const node: BuilderNode = { id: newNodeId(), type, props: defaultProps(widget), ...(widget.container ? { children: [] } : {}) };
    commit(insertNode(tree.root, target.id, node, index));
    setSelectedId(node.id);
  }

  function duplicateSelected() {
    if (selectedId === 'root') return;
    const parent = findParent(tree.root, selectedId);
    const node = findNode(tree.root, selectedId);
    if (!parent || !node) return;
    const copy = duplicateNode(node);
    const index = (parent.children ?? []).findIndex((child) => child.id === selectedId) + 1;
    commit(insertNode(tree.root, parent.id, copy, index));
    setSelectedId(copy.id);
  }

  function deleteSelected() {
    if (selectedId === 'root') return;
    commit(removeNode(tree.root, selectedId));
    setSelectedId('root');
  }

  function patchSelected(patch: Partial<BuilderNode>) {
    commit(replaceNode(tree.root, selectedId, (node) => ({ ...node, ...patch })));
  }
  function patchProps(props: Record<string, unknown>) {
    commit(replaceNode(tree.root, selectedId, (node) => ({ ...node, props: { ...(node.props ?? {}), ...props } })));
  }
  function patchStyle(prop: string, value: string) {
    commit(replaceNode(tree.root, selectedId, (node) => {
      const styles = { ...(node.styles ?? {}) };
      const forDevice = { ...(styles[device] ?? {}) };
      if (value === '') delete forDevice[prop];
      else forDevice[prop] = value;
      styles[device] = forDevice;
      return { ...node, styles };
    }));
  }

  const grouped = useMemo(() => {
    const filtered = widgets.filter((widget) =>
      !search.trim() || widget.label.toLowerCase().includes(search.trim().toLowerCase()) || widget.type.includes(search.trim().toLowerCase())
    );
    const map = new Map<string, WidgetDefinition[]>();
    for (const widget of filtered) {
      map.set(widget.group, [...(map.get(widget.group) ?? []), widget]);
    }
    return Array.from(map.entries());
  }, [widgets, search]);

  const styleValue = (prop: string) => String(selected.styles?.[device]?.[prop] ?? '');

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100vh-8rem)] lg:flex-row">
      {/* ---------------- Left: widget library + layer tree ---------------- */}
      <aside className="flex max-h-96 w-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white lg:max-h-none lg:w-64 lg:shrink-0">
        <div className="border-b border-gray-200 p-3">
          <input
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
            placeholder="Search elements…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {grouped.map(([group, entries]) => (
            <div key={group} className="mb-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{group}</p>
              <div className="grid grid-cols-2 gap-2">
                {entries.map((widget) => (
                  <button
                    key={widget.type}
                    type="button"
                    draggable
                    onDragStart={() => { dragType.current = widget.type; dragNodeId.current = null; }}
                    onClick={() => addWidget(widget.type)}
                    className="flex flex-col items-center gap-1 rounded-lg border border-gray-200 p-2 text-center text-[11px] hover:border-slate-400 hover:bg-[#E5E7EB]"
                    title={`${widget.label} — drag onto the canvas`}
                  >
                    <span className="text-base">{widget.icon}</span>
                    <span className="line-clamp-2 leading-tight">{widget.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="max-h-56 overflow-y-auto border-t border-gray-200 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Layers</p>
          <LayerTree node={tree.root} selectedId={selectedId} onSelect={setSelectedId} depth={0} />
        </div>
      </aside>

      {/* ---------------- Center: canvas ---------------- */}
      <section className="flex min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-2">
          <div className="flex flex-wrap gap-1">
            {(['desktop', 'tablet', 'mobile'] as Breakpoint[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDevice(option)}
                className={`rounded px-2 py-1 text-xs capitalize ${device === option ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {option}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <button type="button" onClick={undo} disabled={history.past.length === 0} className="rounded px-2 py-1 text-xs text-gray-600 disabled:opacity-40 hover:bg-gray-100">↶ Undo</button>
            <button type="button" onClick={redo} disabled={history.future.length === 0} className="rounded px-2 py-1 text-xs text-gray-600 disabled:opacity-40 hover:bg-gray-100">↷ Redo</button>
            <button type="button" onClick={duplicateSelected} className="rounded px-2 py-1 text-xs text-gray-600 hover:bg-gray-100">⧉ Duplicate</button>
            <button type="button" onClick={deleteSelected} className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50">🗑 Delete</button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4">
          <div className="mx-auto bg-white shadow-sm transition-all" style={{ width: DEVICE_WIDTH[device], maxWidth: '100%' }}>
            <CanvasNode
              node={tree.root}
              device={device}
              selectedId={selectedId}
              widgets={widgets}
              onSelect={setSelectedId}
              onDropWidget={(parentId, index) => {
                if (dragType.current) { addWidget(dragType.current, parentId, index); dragType.current = null; }
                else if (dragNodeId.current) { commit(moveNode(tree.root, dragNodeId.current, parentId, index)); dragNodeId.current = null; }
              }}
              onDragNode={(id) => { dragNodeId.current = id; dragType.current = null; }}
            />
          </div>
        </div>
      </section>

      {/* ---------------- Right: inspector ---------------- */}
      <aside className="flex w-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white lg:w-80 lg:shrink-0">
        <div className="border-b border-gray-200 px-3 py-2">
          <p className="text-sm font-semibold text-gray-900">{definition?.label ?? selected.type}</p>
          <p className="text-xs text-gray-500">#{selected.id} · editing {device}</p>
        </div>
        <div className="flex flex-wrap gap-1 border-b border-gray-200 p-2">
          {STYLE_TABS.map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setTab(entry)}
              className={`rounded px-2 py-1 text-[11px] capitalize ${tab === entry ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              {entry}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
          {tab === 'content' && (
            <>
              {(definition?.props ?? []).map((name) => (
                <div key={name}>
                  <PropField
                    name={name}
                    value={selected.props?.[name]}
                    required={definition?.required?.includes(name)}
                    onChange={(value) => patchProps({ [name]: value })}
                  />
                  {MEDIA_PROPS.includes(name) && (
                    <button
                      type="button"
                      onClick={() => setMediaTarget(name)}
                      className="mt-1 text-[11px] text-primary-600 hover:underline"
                    >
                      Choose from media library
                    </button>
                  )}
                </div>
              ))}
              {selected.type === 'form' && (
                <FormDesigner
                  formId={selected.props?.formId as number | string | undefined}
                  onSelect={(form) => patchProps({ formId: form.id })}
                />
              )}
              {definition?.queryable && (
                <QueryEditor
                  query={selected.query}
                  onChange={(query) => patchSelected({ query })}
                />
              )}
              {(definition?.props ?? []).length === 0 && !definition?.queryable && (
                <p className="text-xs text-gray-500">This element has no content settings — style it from the other tabs.</p>
              )}
            </>
          )}

          {tab === 'layout' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Display"><Select value={styleValue('display')} onChange={(v) => patchStyle('display', v)} options={['', 'block', 'flex', 'grid', 'inline-flex', 'none']} /></Field>
              <Field label="Direction"><Select value={styleValue('flexDirection')} onChange={(v) => patchStyle('flexDirection', v)} options={['', 'row', 'column', 'row-reverse', 'column-reverse']} /></Field>
              <Field label="Justify"><Select value={styleValue('justifyContent')} onChange={(v) => patchStyle('justifyContent', v)} options={['', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around']} /></Field>
              <Field label="Align"><Select value={styleValue('alignItems')} onChange={(v) => patchStyle('alignItems', v)} options={['', 'stretch', 'flex-start', 'center', 'flex-end']} /></Field>
              <Field label="Gap"><Text value={styleValue('gap')} onChange={(v) => patchStyle('gap', v)} placeholder="16px" /></Field>
              <Field label="Columns"><Text value={styleValue('gridTemplateColumns')} onChange={(v) => patchStyle('gridTemplateColumns', v)} placeholder="repeat(3,1fr)" /></Field>
              <Field label="Width"><Text value={styleValue('width')} onChange={(v) => patchStyle('width', v)} placeholder="100%" /></Field>
              <Field label="Max width"><Text value={styleValue('maxWidth')} onChange={(v) => patchStyle('maxWidth', v)} placeholder="1200px" /></Field>
              <Field label="Min height"><Text value={styleValue('minHeight')} onChange={(v) => patchStyle('minHeight', v)} placeholder="240px" /></Field>
              <Field label="Overflow"><Select value={styleValue('overflow')} onChange={(v) => patchStyle('overflow', v)} options={['', 'visible', 'hidden', 'auto']} /></Field>
              <Field label="Position"><Select value={styleValue('position')} onChange={(v) => patchStyle('position', v)} options={['', 'static', 'relative', 'absolute', 'sticky']} /></Field>
              <Field label="Z-index (0–100)"><Text value={styleValue('zIndex')} onChange={(v) => patchStyle('zIndex', v)} placeholder="0" /></Field>
            </div>
          )}

          {tab === 'typography' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Font size"><Text value={styleValue('fontSize')} onChange={(v) => patchStyle('fontSize', v)} placeholder="16px" /></Field>
              <Field label="Weight"><Select value={styleValue('fontWeight')} onChange={(v) => patchStyle('fontWeight', v)} options={['', '300', '400', '500', '600', '700', '800']} /></Field>
              <Field label="Line height"><Text value={styleValue('lineHeight')} onChange={(v) => patchStyle('lineHeight', v)} placeholder="1.5" /></Field>
              <Field label="Letter spacing"><Text value={styleValue('letterSpacing')} onChange={(v) => patchStyle('letterSpacing', v)} placeholder="0.02em" /></Field>
              <Field label="Align"><Select value={styleValue('textAlign')} onChange={(v) => patchStyle('textAlign', v)} options={['', 'left', 'center', 'right', 'justify']} /></Field>
              <Field label="Transform"><Select value={styleValue('textTransform')} onChange={(v) => patchStyle('textTransform', v)} options={['', 'none', 'uppercase', 'lowercase', 'capitalize']} /></Field>
              <Field label="Colour"><Color value={styleValue('color')} onChange={(v) => patchStyle('color', v)} /></Field>
              <Field label="Font family"><Text value={styleValue('fontFamily')} onChange={(v) => patchStyle('fontFamily', v)} placeholder="Inter, sans-serif" /></Field>
            </div>
          )}

          {tab === 'background' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Background"><Color value={styleValue('backgroundColor')} onChange={(v) => patchStyle('backgroundColor', v)} /></Field>
              <Field label="Image URL"><Text value={styleValue('backgroundImage')} onChange={(v) => patchStyle('backgroundImage', v ? `url(${v.replace(/^url\((.*)\)$/, '$1')})` : '')} placeholder="https://…" /></Field>
              <Field label="Size"><Select value={styleValue('backgroundSize')} onChange={(v) => patchStyle('backgroundSize', v)} options={['', 'cover', 'contain', 'auto']} /></Field>
              <Field label="Position"><Text value={styleValue('backgroundPosition')} onChange={(v) => patchStyle('backgroundPosition', v)} placeholder="center" /></Field>
              <Field label="Border radius"><Text value={styleValue('borderRadius')} onChange={(v) => patchStyle('borderRadius', v)} placeholder="12px" /></Field>
              <Field label="Border width"><Text value={styleValue('borderWidth')} onChange={(v) => patchStyle('borderWidth', v)} placeholder="1px" /></Field>
              <Field label="Border colour"><Color value={styleValue('borderColor')} onChange={(v) => patchStyle('borderColor', v)} /></Field>
              <Field label="Shadow"><Text value={styleValue('boxShadow')} onChange={(v) => patchStyle('boxShadow', v)} placeholder="0 4px 12px rgba(0,0,0,.08)" /></Field>
            </div>
          )}

          {tab === 'spacing' && (
            <div className="grid grid-cols-2 gap-2">
              {['padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft'].map((prop) => (
                <Field key={prop} label={prop.replace(/([A-Z])/g, ' $1')}>
                  <Text value={styleValue(prop)} onChange={(v) => patchStyle(prop, v)} placeholder="0px" />
                </Field>
              ))}
            </div>
          )}

          {tab === 'animation' && (
            <div className="space-y-2">
              <Field label="Entrance">
                <Select
                  value={selected.animation?.effect ?? 'none'}
                  onChange={(v) => patchSelected({ animation: { ...(selected.animation ?? {}), effect: v as 'fade' } })}
                  options={['none', 'fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'bounce', 'rotate']}
                />
              </Field>
              <Field label="Duration (ms)">
                <Text value={String(selected.animation?.duration ?? '')} onChange={(v) => patchSelected({ animation: { ...(selected.animation ?? {}), duration: Number(v) || 400 } })} placeholder="400" />
              </Field>
              <Field label="Delay (ms)">
                <Text value={String(selected.animation?.delay ?? '')} onChange={(v) => patchSelected({ animation: { ...(selected.animation ?? {}), delay: Number(v) || 0 } })} placeholder="0" />
              </Field>
              <Field label="Hover">
                <Select
                  value={selected.animation?.hover ?? 'none'}
                  onChange={(v) => patchSelected({ animation: { ...(selected.animation ?? {}), hover: v as 'lift' } })}
                  options={['none', 'lift', 'scale', 'glow']}
                />
              </Field>
              <p className="text-xs text-gray-500">Animations are wrapped in a reduced-motion media query, so visitors who ask for less motion never see them.</p>
            </div>
          )}

          {tab === 'visibility' && (
            <ConditionEditor
              conditions={selected.conditions ?? []}
              onChange={(conditions) => patchSelected({ conditions })}
            />
          )}

          {tab === 'advanced' && (
            <div className="space-y-2">
              <Field label="CSS class"><Text value={selected.className ?? ''} onChange={(v) => patchSelected({ className: v })} placeholder="promo-section" /></Field>
              <Field label="Custom CSS (use & for this element)">
                <textarea
                  className="h-32 w-full rounded border border-gray-300 p-2 font-mono text-xs disabled:bg-gray-100"
                  disabled={!canWriteCode}
                  value={selected.customCss ?? ''}
                  onChange={(event) => patchSelected({ customCss: event.target.value })}
                  placeholder="& { border: 1px solid #eee }"
                />
              </Field>
              {!canWriteCode && (
                <p className="text-xs text-amber-700">
                  Custom CSS is limited to developer and super-admin accounts. Anything typed here is stripped on save.
                </p>
              )}
            </div>
          )}
        </div>
      </aside>

      <MediaPicker
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        onSelect={(asset: MediaAsset) => {
          if (!mediaTarget) return;
          // Alt text travels with the image so the publish check passes.
          patchProps({ [mediaTarget]: asset.url, ...(mediaTarget === 'src' && asset.alt ? { alt: asset.alt } : {}) });
          setMediaTarget(null);
        }}
      />
    </div>
  );
}

const MEDIA_PROPS = ['src', 'image', 'poster', 'logo', 'ogImage'];

// ---- Canvas ---------------------------------------------------------------

function CanvasNode({ node, device, selectedId, widgets, onSelect, onDropWidget, onDragNode }: {
  node: BuilderNode; device: Breakpoint; selectedId: string; widgets: WidgetDefinition[];
  onSelect: (id: string) => void;
  onDropWidget: (parentId: string, index: number) => void;
  onDragNode: (id: string) => void;
}) {
  const [over, setOver] = useState(false);
  const definition = widgets.find((widget) => widget.type === node.type);
  const renderer = WIDGET_RENDERERS[node.type];
  const isSelected = node.id === selectedId;

  const children = definition?.container
    ? (node.children ?? []).map((child) => (
      <CanvasNode key={child.id} node={child} device={device} selectedId={selectedId} widgets={widgets} onSelect={onSelect} onDropWidget={onDropWidget} onDragNode={onDragNode} />
    ))
    : undefined;

  return (
    <div
      data-wb={node.id}
      draggable={node.id !== 'root'}
      onDragStart={(event) => { event.stopPropagation(); onDragNode(node.id); }}
      onDragOver={(event) => { if (definition?.container) { event.preventDefault(); event.stopPropagation(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!definition?.container) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(false);
        onDropWidget(node.id, node.children?.length ?? 0);
      }}
      onClick={(event) => { event.stopPropagation(); onSelect(node.id); }}
      // Selecting a node on the canvas was pointer-only. It is the entry
      // point to every editing action, so without this a keyboard user
      // cannot edit anything at all. Reordering by DRAG still has no
      // keyboard equivalent — that is a known gap, tracked in
      // docs/ops/accessibility-runbook.md, not something this role hides.
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`Select ${definition?.label ?? node.type}`}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onSelect(node.id);
      }}
      style={inlineStylesFor(node, device)}
      className={`relative ${isSelected ? 'outline outline-2 outline-primary-500' : 'hover:outline hover:outline-1 hover:outline-primary-200'} ${over ? 'bg-[#E5E7EB]' : ''}`}
    >
      {isSelected && (
        <span className="pointer-events-none absolute -top-5 left-0 z-10 rounded bg-primary-600 px-1.5 py-0.5 text-[10px] text-white">
          {definition?.label ?? node.type}
        </span>
      )}
      {renderer ? renderer({ node, data: undefined, children }) : <div className="p-2 text-xs text-red-600">Unknown widget: {node.type}</div>}
      {definition?.container && (node.children?.length ?? 0) === 0 && (
        <p className="border border-dashed border-gray-300 p-6 text-center text-xs text-gray-400">Drop elements here</p>
      )}
    </div>
  );
}

function LayerTree({ node, selectedId, onSelect, depth }: { node: BuilderNode; selectedId: string; onSelect: (id: string) => void; depth: number }) {
  return (
    <div>
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        className={`block w-full truncate rounded px-1 py-0.5 text-left text-xs ${node.id === selectedId ? 'bg-[#E5E7EB] text-slate-800' : 'text-gray-600 hover:bg-gray-100'}`}
        style={{ paddingLeft: 4 + depth * 10 }}
      >
        {node.type}
      </button>
      {(node.children ?? []).map((child) => (
        <LayerTree key={child.id} node={child} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
      ))}
    </div>
  );
}

// ---- Inspector primitives -------------------------------------------------

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block capitalize text-gray-600">{label}</span>
      {children}
    </label>
  );
}
function Text({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <input className="w-full rounded border border-gray-300 px-2 py-1 text-xs" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />;
}
function Select({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <select className="w-full rounded border border-gray-300 px-2 py-1 text-xs" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option} value={option}>{option || '—'}</option>)}
    </select>
  );
}
function Color({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex gap-1">
      <input type="color" value={/^#/.test(value) ? value : '#000000'} onChange={(event) => onChange(event.target.value)} className="h-7 w-9 rounded border border-gray-300" />
      <input className="w-full rounded border border-gray-300 px-2 py-1 text-xs" value={value} onChange={(event) => onChange(event.target.value)} placeholder="#111827" />
    </div>
  );
}

function PropField({ name, value, required, onChange }: { name: string; value: unknown; required?: boolean; onChange: (value: unknown) => void }) {
  const isBool = typeof value === 'boolean' || ['showPrice', 'showRating', 'showAddToCart', 'autoplay', 'loop', 'muted', 'controls', 'dismissible', 'fullWidth', 'iconOnly', 'showCount', 'zoom', 'thumbnails', 'collapsible', 'multiple', 'overlay', 'sticky', 'showName', 'reverse', 'showSummary', 'showSuggestions', 'showSearchIcons', 'showIcons', 'showSlug', 'showSlugs', 'showCompareAt', 'showDiscount', 'showQuantity', 'showEmail', 'showPhone', 'showFollow', 'showForm', 'showArrows', 'collapsed', 'showBreadcrumbs'].includes(name);
  const isObject = Array.isArray(value) || (value && typeof value === 'object');
  if (isObject) {
    return (
      <Field label={`${name}${required ? ' *' : ''} (JSON)`}>
        <textarea
          className="h-24 w-full rounded border border-gray-300 p-2 font-mono text-[11px]"
          defaultValue={JSON.stringify(value, null, 1)}
          onBlur={(event) => { try { onChange(JSON.parse(event.target.value)); } catch { /* keep previous value on invalid JSON */ } }}
        />
      </Field>
    );
  }
  if (isBool) {
    return (
      <label className="flex items-center gap-2 text-xs text-gray-700">
        <input type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} />
        {name}
      </label>
    );
  }
  if (name === 'text' || name === 'html' || name === 'body' || name === 'description') {
    return (
      <Field label={`${name}${required ? ' *' : ''}`}>
        <textarea className="h-20 w-full rounded border border-gray-300 p-2 text-xs" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} />
      </Field>
    );
  }
  return (
    <Field label={`${name}${required ? ' *' : ''}`}>
      <Text value={String(value ?? '')} onChange={(next) => onChange(next)} />
    </Field>
  );
}

function QueryEditor({ query, onChange }: { query: BuilderNode['query']; onChange: (query: BuilderNode['query']) => void }) {
  const current = query ?? { source: 'products' as const, sort: 'newest' as const, limit: 12 };
  const patch = (values: Partial<NonNullable<BuilderNode['query']>>) => onChange({ ...current, ...values });
  return (
    <div className="space-y-2 rounded-lg border border-gray-200 p-2">
      <p className="text-xs font-semibold text-gray-700">Data query</p>
      <Field label="Source">
        <Select value={current.source ?? 'products'} onChange={(v) => patch({ source: v as 'products' })} options={['products', 'categories', 'collections', 'stores', 'reviews', 'blog']} />
      </Field>
      <Field label="Category slug"><Text value={current.categorySlug ?? ''} onChange={(v) => patch({ categorySlug: v || undefined })} placeholder="electronics" /></Field>
      <Field label="Sort">
        <Select value={current.sort ?? 'newest'} onChange={(v) => patch({ sort: v as 'newest' })} options={['newest', 'oldest', 'price_asc', 'price_desc', 'rating', 'popularity', 'sales', 'name']} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Limit (max 48)"><Text value={String(current.limit ?? 12)} onChange={(v) => patch({ limit: Math.min(48, Math.max(1, Number(v) || 12)) })} /></Field>
        <Field label="Min rating"><Text value={String(current.minRating ?? '')} onChange={(v) => patch({ minRating: v ? Number(v) : undefined })} /></Field>
      </div>
      <label className="flex items-center gap-2 text-xs text-gray-700">
        <input type="checkbox" checked={current.inStockOnly === true} onChange={(event) => patch({ inStockOnly: event.target.checked })} />
        In stock only
      </label>
      <p className="text-[11px] text-gray-500">Results come from the live catalog and are always limited to your store.</p>
    </div>
  );
}

function ConditionEditor({ conditions, onChange }: { conditions: NonNullable<BuilderNode['conditions']>; onChange: (conditions: NonNullable<BuilderNode['conditions']>) => void }) {
  return (
    <div className="space-y-2">
      {conditions.map((condition, index) => (
        <div key={index} className="space-y-1 rounded border border-gray-200 p-2">
          <Select
            value={condition.type}
            onChange={(v) => onChange(conditions.map((entry, i) => i === index ? { ...entry, type: v } : entry))}
            options={['authenticated', 'guest', 'role', 'device', 'country', 'vendor', 'category', 'product', 'customer_segment', 'campaign', 'sale_active', 'first_time_visitor']}
          />
          <div className="flex gap-1">
            <Select
              value={condition.operator ?? 'is'}
              onChange={(v) => onChange(conditions.map((entry, i) => i === index ? { ...entry, operator: v as 'is' } : entry))}
              options={['is', 'is_not', 'in', 'not_in']}
            />
            <Text value={String(condition.value ?? '')} onChange={(v) => onChange(conditions.map((entry, i) => i === index ? { ...entry, value: v } : entry))} placeholder="value" />
          </div>
          <button type="button" className="text-[11px] text-red-600" onClick={() => onChange(conditions.filter((_, i) => i !== index))}>Remove</button>
        </div>
      ))}
      <button
        type="button"
        className="w-full rounded border border-dashed border-gray-300 py-1 text-xs text-gray-600 hover:border-primary-400"
        onClick={() => onChange([...conditions, { type: 'authenticated', operator: 'is' }])}
      >
        + Add condition
      </button>
      <p className="text-[11px] text-gray-500">Conditions are checked on the server — hidden sections are never sent to the browser.</p>
    </div>
  );
}

function defaultProps(widget: WidgetDefinition): Record<string, unknown> {
  switch (widget.type) {
    case 'heading': return { text: 'New heading', level: 2 };
    case 'text': return { text: 'Write something about your store…' };
    case 'button': return { label: 'Shop now', href: '/products', variant: 'primary' };
    case 'image': return { src: '', alt: '' };
    case 'hero': return { heading: 'Welcome to our store', subheading: 'Discover this week’s picks', buttonLabel: 'Shop now', buttonHref: '/products' };
    case 'product_grid': return { columns: 4, showPrice: true, showRating: true, showAddToCart: true };
    case 'cta': return { heading: 'Ready to order?', body: 'Checkout is fast and secure.', buttonLabel: 'Browse products', buttonHref: '/products', align: 'center' };
    case 'faq': return { items: [{ question: 'How long is delivery?', answer: 'Most orders arrive in 2–5 days.' }] };
    case 'countdown': return { endsAt: new Date(Date.now() + 86_400_000).toISOString(), label: 'Ends in' };
    case 'grid': return { columns: 3, gap: 16 };
    default: return {};
  }
}
