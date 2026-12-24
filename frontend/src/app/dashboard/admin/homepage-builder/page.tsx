'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { isTemplatePage, pageName } from '@/lib/websitePages';
import { clearPublicDataCache } from '@/lib/publicDataCache';
import SiteStylePanel from '@/components/homepage-builder/SiteStylePanel';
import PageSettingsPanel, { SeoFields } from '@/components/homepage-builder/PageSettingsPanel';
import { PREVIEW_MESSAGE } from '@/components/homepage-builder/usePageLayout';
import SectionInspector, { FooterEditor, fromLocal } from '@/components/homepage-builder/SectionInspector';
import { Check, ColorField, errorMessage, Field, ImageField, Select, SMALL } from '@/components/homepage-builder/fields';
import { BUILTIN_LABELS, CUSTOM_LABELS, newId, newSection, sectionLabel, STARTER_TEMPLATES, type Device, type Footer, type Header, type Layout, type PageSettings, type Section } from '@/components/homepage-builder/types';

const BASE = '/admin/homepage-builder';
const WIDTHS: Record<Device, number> = { desktop: 1440, tablet: 820, mobile: 390 };
const PRIMARY = 'rounded-lg bg-[#b8860b] px-4 py-2 text-sm font-bold text-white hover:bg-[#8c6908] disabled:opacity-40';

interface State {
  canReplace?: boolean;
  draft: Layout; revision: number; published: boolean; publishedAt: string | null; hasUnpublishedChanges: boolean;
  schedule: { publishAt: string; revertAt: string | null } | null; revertAt: string | null;
  activeTemplate: string; isSuper: boolean; canPublish: boolean; adminAccess: { edit: boolean; publish: boolean } | null;
}
type Panel = 'none' | 'versions' | 'audit' | 'schedule' | 'access';

const when = (value: string) => new Date(value).toLocaleString();

function Builder({ page }: { page: string }) {
  const home = page === '/';
  const name = pageName(page);
  // Every call names its page; the homepage keeps the plain address.
  const at = useCallback((path: string) => (home ? `${BASE}${path}` : `${BASE}${path}?page=${encodeURIComponent(page)}`), [home, page]);
  // A template page such as /products/[id] needs one real address to show.
  const [address, setAddress] = useState(isTemplatePage(page) ? '' : page);
  const [state, setState] = useState<State | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string>(home ? 'header' : 'page');
  const [device, setDevice] = useState<Device>('desktop');
  const [templates, setTemplates] = useState<Array<{ id: number; name: string; section: Section }>>([]);
  const [panel, setPanel] = useState<Panel>('none');
  const [versions, setVersions] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [schedule, setSchedule] = useState({ publishAt: '', revertAt: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [frameReady, setFrameReady] = useState(0);
  const [boxWidth, setBoxWidth] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const dragged = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [main, saved] = await Promise.all([api.get(at('')), api.get(`${BASE}/templates`)]);
      setState(main.data.data);
      setLayout(main.data.data.draft);
      setTemplates(saved.data.data);
      setDirty(false);
      setError('');
    } catch (e) { setError(errorMessage(e)); }
  }, [at]);
  useEffect(() => { void load(); }, [load]);

  // Warn before losing edits: closing the tab, or following a link inside the app.
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const click = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.('a[href]');
      if (link && link.getAttribute('target') !== '_blank' && !window.confirm('You have unsaved page changes. Leave without saving?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);

  useEffect(() => {
    const ready = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === `${PREVIEW_MESSAGE}:ready`) setFrameReady((n) => n + 1);
    };
    window.addEventListener('message', ready);
    return () => window.removeEventListener('message', ready);
  }, []);

  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry!.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [!!layout]); // eslint-disable-line react-hooks/exhaustive-deps

  // The preview answers "Edit the built-in text" with the page's text as sections.
  useEffect(() => {
    const copied = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== `${PREVIEW_MESSAGE}:copied`) return;
      const found = event.data.sections as Section[];
      if (!found.length) { toast.error('No text was found on this page yet. Wait for the preview to load and try again.'); return; }
      setLayout((old) => old && {
        ...old,
        page: { background: '', hideHeader: false, hideFooter: false, ...old.page, mode: 'replace' },
        sections: [...old.sections.filter((s) => s.placement === 'before'), ...found, ...old.sections.filter((s) => s.placement !== 'before')],
      });
      setDirty(true);
      toast.success(`${found.length} sections copied. Save the draft to keep them.`);
    };
    window.addEventListener('message', copied);
    return () => window.removeEventListener('message', copied);
  }, []);

  // Send the unsaved layout, with live marketplace data, to the preview frame.
  useEffect(() => {
    if (!layout || !frameReady) return;
    let stale = false;
    const timer = setTimeout(() => {
      api.post(at('/preview'), { layout })
        .then((res) => {
          if (stale) return;
          setPreviewError('');
          const { layout: checked, data } = res.data.data;
          frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, layout: { header: checked.header, footer: checked.footer, theme: checked.theme, page: checked.page, sections: checked.sections, data } }, window.location.origin);
        })
        .catch((e) => { if (!stale) setPreviewError(errorMessage(e)); });
    }, 500);
    return () => { stale = true; clearTimeout(timer); };
  }, [layout, frameReady, at]);

  if (error) return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" className={SMALL} onClick={() => void load()}>Try again</button></div>;
  if (!state || !layout) return <p role="status" className="text-sm text-slate-500">Loading Homepage Builder…</p>;

  const change = (next: Layout) => { setLayout(next); setDirty(true); };
  const sections = (next: Section[]) => change({ ...layout, sections: next });
  const current = layout.sections.find((s) => s.id === selected);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= layout.sections.length || from === to) return;
    const next = [...layout.sections];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    sections(next);
  };
  const add = (section: Section) => {
    const at = layout.sections.findIndex((s) => s.id === selected);
    const next = [...layout.sections];
    next.splice(at < 0 ? next.length : at + 1, 0, section);
    sections(next);
    setSelected(section.id);
  };
  const addChosen = (value: string) => {
    const [kind, key] = [value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)];
    if (kind === 'type') add(newSection(key));
    if (kind === 'starter') add(STARTER_TEMPLATES[Number(key)]!.build());
    if (kind === 'saved') { const t = templates.find((x) => x.id === Number(key)); if (t) add({ ...structuredClone(t.section), id: newId() }); }
  };

  async function act(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try { await work(); if (done) toast.success(done); return true; }
    catch (e) { toast.error(errorMessage(e)); return false; }
    finally { setBusy(false); }
  }
  /** Saves pending edits and returns the revision to publish or schedule. */
  async function save(): Promise<number> {
    if (!dirty) return state!.revision;
    const res = await api.put(at('/draft'), { layout, revision: state!.revision });
    const { revision, layout: saved } = res.data.data;
    setState((old) => old && { ...old, revision, hasUnpublishedChanges: true });
    setLayout(saved);
    setDirty(false);
    return revision;
  }
  const refreshAfter = async () => { clearPublicDataCache('/storefront/homepage'); await load(); };

  const publish = () => {
    const note = home && state.activeTemplate !== 'MARKETPLACE' ? `\n\nThe ${state.activeTemplate} template is live now. Publishing switches the homepage to the Marketplace template.` : '';
    if (!window.confirm(`Publish this draft to the live ${home ? 'homepage' : `page ${page}`}?${note}`)) return;
    void act(async () => { await api.post(at('/publish'), { revision: await save() }); await refreshAfter(); }, home ? 'Homepage published' : 'Page published');
  };
  const openPanel = (next: Panel) => {
    setPanel(panel === next ? 'none' : next);
    if (next === 'versions') void act(async () => setVersions((await api.get(at('/versions'))).data.data));
    if (next === 'audit') void act(async () => setAudit((await api.get(at('/audit'))).data.data));
  };
  const restore = (id: number, live: boolean) => {
    if (dirty && !window.confirm('Restoring replaces your unsaved changes. Continue?')) return;
    if (live && !window.confirm('Make this version live?')) return;
    void act(async () => { await api.post(at(`/versions/${id}/restore`), { publish: live }); setPanel('none'); await refreshAfter(); }, live ? 'Version restored and published' : 'Version loaded into the draft');
  };
  const saveTemplate = (section: Section) => {
    const name = window.prompt('Name this section template', sectionLabel(section));
    if (!name?.trim()) return;
    void act(async () => { const res = await api.post(`${BASE}/templates`, { name, section }); setTemplates((all) => [...all, res.data.data]); }, 'Template saved');
  };

  const header = (patch: Partial<Header>) => change({ ...layout, header: { ...layout.header, ...patch } });
  const footer = (patch: Partial<Footer>) => change({ ...layout, footer: { ...layout.footer, ...patch } });
  const pageSettings = (patch: Partial<PageSettings>) => change({ ...layout, page: { mode: 'around', background: '', hideHeader: false, hideFooter: false, ...layout.page, ...patch } });
  const scale = boxWidth ? Math.min(1, boxWidth / WIDTHS[device]) : 1;
  const frameHeight = 760;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black text-slate-900">{home ? 'Homepage Builder' : `Page: ${name}`}</h1>
        <p className="text-xs text-slate-500"><Link className="underline" href="/dashboard/admin/page-builder">All website pages</Link>{!home && <> · {page}{isTemplatePage(page) && ' (applies to every page of this kind)'}</>}</p>
        <p className="text-sm text-slate-600" data-testid="status">
          {dirty ? 'Unsaved changes' : 'Draft saved'} · {state.published ? `Live since ${when(state.publishedAt!)}${state.hasUnpublishedChanges ? ', draft differs' : ''}` : home ? 'The built-in layout is live' : 'Not published'}
          {state.schedule && ` · Scheduled for ${when(state.schedule.publishAt)}`}
          {state.revertAt && ` · Switches back ${when(state.revertAt)}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={SMALL} disabled={busy || !dirty} onClick={() => void act(save, 'Draft saved')}>Save draft</button>
        {home && <a className={SMALL} href="/dashboard/admin/homepage-builder/preview" target="_blank" rel="noreferrer" title="Shows the last saved draft">Open preview</a>}
        {state.canPublish && <button type="button" className={SMALL} onClick={() => openPanel('schedule')}>Schedule</button>}
        <button type="button" className={SMALL} onClick={() => openPanel('versions')}>Versions</button>
        <button type="button" className={SMALL} onClick={() => openPanel('audit')}>History</button>
        {state.isSuper && <button type="button" className={SMALL} onClick={() => openPanel('access')}>Admin access</button>}
        {state.canPublish && state.published && <button type="button" className={SMALL} disabled={busy} onClick={() => { if (window.confirm('Remove the published layout from the live page? Your draft and versions are kept.')) void act(async () => { await api.post(at('/unpublish')); await refreshAfter(); }, 'Unpublished'); }}>Unpublish</button>}
        {state.canPublish && <button type="button" className={PRIMARY} disabled={busy} onClick={publish}>Publish</button>}
      </div>
    </div>

    {home && state.activeTemplate !== 'MARKETPLACE' && <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">The {state.activeTemplate} template is currently live. This builder controls the Marketplace template.</p>}

    {panel === 'schedule' && <section aria-label="Schedule" className="space-y-3 rounded-xl border bg-white p-4">
      <p className="text-sm">Publishes a copy of the draft as it is now. Later edits do not change the scheduled copy. Times are your local time.</p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Publish at" type="datetime-local" value={schedule.publishAt} onChange={(publishAt) => setSchedule({ ...schedule, publishAt })} />
        <Field label="Switch back at (optional)" type="datetime-local" value={schedule.revertAt} onChange={(revertAt) => setSchedule({ ...schedule, revertAt })} />
        <button type="button" className={PRIMARY} disabled={busy || !schedule.publishAt} onClick={() => void act(async () => {
          await api.post(at('/schedule'), { revision: await save(), publishAt: fromLocal(schedule.publishAt), revertAt: schedule.revertAt ? fromLocal(schedule.revertAt) : null });
          setPanel('none'); await load();
        }, 'Publication scheduled')}>Schedule publication</button>
        {(state.schedule || state.revertAt) && <button type="button" className={SMALL} onClick={() => void act(async () => { await api.delete(at('/schedule')); await load(); }, 'Schedule cancelled')}>Cancel schedule</button>}
      </div>
    </section>}

    {panel === 'versions' && <section aria-label="Versions" className="rounded-xl border bg-white p-4">
      {!versions.length && <p className="text-sm text-slate-600">Nothing has been published yet.</p>}
      <ul className="divide-y">{versions.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span>Version {v.version} · {when(v.createdAt)}{v.by && ` · ${v.by}`}{v.label && ` · ${v.label}`}</span>
        <span className="flex gap-2">
          <button type="button" className={SMALL} onClick={() => restore(v.id, false)}>Load into draft</button>
          {state.canPublish && <button type="button" className={SMALL} onClick={() => restore(v.id, true)}>Restore live</button>}
        </span>
      </li>)}</ul>
    </section>}

    {panel === 'audit' && <section aria-label="History" className="max-h-72 overflow-y-auto rounded-xl border bg-white p-4">
      <ul className="divide-y">{audit.map((a) => <li key={a.id} className="py-2 text-xs">
        <strong>{a.action.replace(/^homepage_/, '').replace(/_/g, ' ')}</strong> · {when(a.at)} · {a.by ?? 'System'}
        {a.changes && <span className="block text-slate-600">{Object.entries(a.changes).filter(([, v]) => (Array.isArray(v) ? v.length : v)).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' · ')}</span>}
      </li>)}</ul>
    </section>}

    {panel === 'access' && state.adminAccess && <section aria-label="Admin access" className="space-y-2 rounded-xl border bg-white p-4">
      <p className="text-sm">What accounts with the Admin role may do with website pages. This applies to every Admin.</p>
      {(['edit', 'publish'] as const).map((key) => <Check key={key} label={key === 'edit' ? 'Edit drafts and templates' : 'Publish, schedule, restore live and switch templates'} checked={state.adminAccess![key]}
        onChange={(on) => void act(async () => {
          const res = await api.put(`${BASE}/admin-access`, { ...state.adminAccess, [key]: on, ...(key === 'edit' && !on ? { publish: false } : {}) });
          setState((old) => old && { ...old, adminAccess: res.data.data });
        }, 'Admin access updated')} />)}
    </section>}

    <div className="grid gap-4 xl:grid-cols-[260px_300px_minmax(0,1fr)]">
      <nav aria-label={home ? 'Homepage sections' : 'Page sections'} className="space-y-2 rounded-xl border bg-white p-3">
        {home ? <button type="button" className={`w-full rounded-lg px-2 py-2 text-left text-sm font-semibold ${selected === 'header' ? 'bg-[#fbf3d6]' : 'hover:bg-slate-50'}`} onClick={() => setSelected('header')}>Header and navigation</button> : <button type="button" className={`w-full rounded-lg px-2 py-2 text-left text-sm font-semibold ${selected === 'page' ? 'bg-[#fbf3d6]' : 'hover:bg-slate-50'}`} onClick={() => setSelected('page')}>Page settings</button>}
        <ol className="max-h-[560px] space-y-1 overflow-y-auto">
          {layout.sections.map((section, index) => <li key={section.id} draggable
            onDragStart={() => { dragged.current = section.id; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); move(layout.sections.findIndex((s) => s.id === dragged.current), index); dragged.current = null; }}
            className={`rounded-lg border p-2 ${selected === section.id ? 'border-[#b8860b] bg-[#fbf3d6]' : 'border-slate-200'}`}>
            <button type="button" className={`w-full cursor-grab truncate text-left text-sm ${section.hidden ? 'text-slate-400 line-through' : 'font-semibold'}`} onClick={() => setSelected(section.id)}>⠿ {sectionLabel(section)}</button>
            <div className="mt-1 flex flex-wrap gap-1 text-xs">
              <button type="button" className="rounded px-1.5 hover:bg-slate-200 disabled:opacity-30" aria-label={`Move ${sectionLabel(section)} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>↑</button>
              <button type="button" className="rounded px-1.5 hover:bg-slate-200 disabled:opacity-30" aria-label={`Move ${sectionLabel(section)} down`} disabled={index === layout.sections.length - 1} onClick={() => move(index, index + 1)}>↓</button>
              <button type="button" className="rounded px-1.5 hover:bg-slate-200" onClick={() => sections(layout.sections.map((s) => (s.id === section.id ? { ...s, hidden: !s.hidden } : s)))}>{section.hidden ? 'Show' : 'Hide'}</button>
              <button type="button" className="rounded px-1.5 hover:bg-slate-200" onClick={() => add({ ...structuredClone(section), id: newId() })}>Duplicate</button>
              <button type="button" className="rounded px-1.5 hover:bg-slate-200" onClick={() => saveTemplate(section)}>Save as template</button>
              <button type="button" className="rounded px-1.5 text-rose-700 hover:bg-rose-50" onClick={() => { if (window.confirm(`Remove "${sectionLabel(section)}" from the draft?`)) sections(layout.sections.filter((s) => s.id !== section.id)); }}>Remove</button>
            </div>
          </li>)}
        </ol>
        {home && <button type="button" className={`w-full rounded-lg px-2 py-2 text-left text-sm font-semibold ${selected === 'theme' ? 'bg-[#fbf3d6]' : 'hover:bg-slate-50'}`} onClick={() => setSelected('theme')}>Site style</button>}
        {home && <button type="button" className={`w-full rounded-lg px-2 py-2 text-left text-sm font-semibold ${selected === 'seo' ? 'bg-[#fbf3d6]' : 'hover:bg-slate-50'}`} onClick={() => setSelected('seo')}>Search and sharing (SEO)</button>}
        {home && <button type="button" className={`w-full rounded-lg px-2 py-2 text-left text-sm font-semibold ${selected === 'footer' ? 'bg-[#fbf3d6]' : 'hover:bg-slate-50'}`} onClick={() => setSelected('footer')}>Footer</button>}
        <label className="block text-xs font-bold">Add section
          <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" value="" onChange={(e) => { if (e.target.value) addChosen(e.target.value); }}>
            <option value="">Choose…</option>
            <optgroup label="Custom sections">{Object.entries(CUSTOM_LABELS).map(([k, v]) => <option key={k} value={`type:${k}`}>{v}</option>)}</optgroup>
            <optgroup label="Starter templates">{STARTER_TEMPLATES.map((t, i) => <option key={t.name} value={`starter:${i}`}>{t.name}</option>)}</optgroup>
            {templates.length > 0 && <optgroup label="Saved templates">{templates.filter((t) => home || !(t.section.type in BUILTIN_LABELS)).map((t) => <option key={t.id} value={`saved:${t.id}`}>{t.name}</option>)}</optgroup>}
            {home && <optgroup label="Marketplace widgets">{Object.entries(BUILTIN_LABELS).map(([k, v]) => <option key={k} value={`type:${k}`}>{v}</option>)}</optgroup>}
          </select>
        </label>
        {templates.length > 0 && <details className="text-xs"><summary className="cursor-pointer font-bold">Saved templates</summary>
          <ul>{templates.map((t) => <li key={t.id} className="flex justify-between py-1"><span className="truncate">{t.name}</span>
            <button type="button" className="text-rose-700" onClick={() => { if (window.confirm(`Delete the template "${t.name}"?`)) void act(async () => { await api.delete(`${BASE}/templates/${t.id}`); setTemplates((all) => all.filter((x) => x.id !== t.id)); }, 'Template deleted'); }}>Delete</button>
          </li>)}</ul>
        </details>}
      </nav>

      <section aria-label="Section settings" className="max-h-[820px] overflow-y-auto rounded-xl border bg-white p-4">
        {selected === 'header' ? <div className="space-y-3">
          <h2 className="text-sm font-black">Header and navigation</h2>
          <ImageField label="Header logo (optional)" value={layout.header.logoUrl} onChange={(logoUrl) => header({ logoUrl })} />
          <p className="text-xs text-slate-500">Logo, menu and colour apply to every public page once published. Search and icons apply to the homepage header.</p>
          <Check label="Show the search bar" checked={layout.header.showSearch} onChange={(showSearch) => header({ showSearch })} />
          <Select label="Search position" value={layout.header.searchPosition} options={[['inline', 'In the header row'], ['above', 'Above the header row'], ['below', 'Below the header row']]} onChange={(value) => header({ searchPosition: value as Header['searchPosition'] })} />
          <Check label="Show the cart icon" checked={layout.header.showCart} onChange={(showCart) => header({ showCart })} />
          <Check label="Show the account icon" checked={layout.header.showAccount} onChange={(showAccount) => header({ showAccount })} />
          <p className="text-xs text-slate-500">A hidden icon is added to the site menu, so shoppers can still reach it.</p>
          <Check label="Show the wishlist icon" checked={layout.header.showWishlist} onChange={(showWishlist) => header({ showWishlist })} />
          <Check label="Show the notifications icon" checked={layout.header.showNotifications} onChange={(showNotifications) => header({ showNotifications })} />
          <ColorField label="Menu bar colour (dark shades only)" value={layout.header.navBackground} onChange={(navBackground) => header({ navBackground })} />
          <p className="text-xs font-bold">Menu items (leave empty for the standard menu)</p>
          {layout.header.navLinks.map((link, i) => <div key={i} className="flex items-end gap-1">
            <Field label="Label" value={link.label} maxLength={40} onChange={(label) => header({ navLinks: layout.header.navLinks.map((l, x) => (x === i ? { ...l, label } : l)) })} />
            <Field label="Link" value={link.url} onChange={(url) => header({ navLinks: layout.header.navLinks.map((l, x) => (x === i ? { ...l, url } : l)) })} />
            <button type="button" className={SMALL} aria-label={`Remove menu item ${i + 1}`} onClick={() => header({ navLinks: layout.header.navLinks.filter((_, x) => x !== i) })}>✕</button>
          </div>)}
          <button type="button" className={SMALL} disabled={layout.header.navLinks.length >= 14} onClick={() => header({ navLinks: [...layout.header.navLinks, { label: 'New item', url: '/' }] })}>Add menu item</button>
        </div> : selected === 'page' && !home ? <PageSettingsPanel page={page} settings={layout.page} canReplace={!!state.canReplace} onChange={pageSettings} onCopy={() => frame.current?.contentWindow?.postMessage({ type: `${PREVIEW_MESSAGE}:copy` }, window.location.origin)} /> : selected === 'theme' ? <SiteStylePanel theme={layout.theme} onChange={(theme) => change({ ...layout, theme })} /> : selected === 'seo' ? <SeoFields page={page} seo={layout.page?.seo} onChange={(seo) => pageSettings({ seo })} /> : selected === 'footer' ? <FooterEditor footer={layout.footer} onChange={footer} /> : current
          ? <div className="space-y-3">
            {!home && layout.page?.mode !== 'replace' && <Select label="Position on the page" value={current.placement ?? 'after'} options={[['before', 'Above the page content'], ['after', 'Below the page content']]} onChange={(placement) => sections(layout.sections.map((s) => (s.id === current.id ? { ...s, placement: placement as 'before' | 'after' } : s)))} />}
            <SectionInspector key={current.id} section={current} onChange={(next) => sections(layout.sections.map((s) => (s.id === next.id ? next : s)))} />
          </div>
          : <p className="text-sm text-slate-500">Select a section to edit it.</p>}
      </section>

      <section aria-label="Preview" className="min-w-0 space-y-2">
        <div className="flex items-center gap-2">
          {(Object.keys(WIDTHS) as Device[]).map((d) => <button key={d} type="button" aria-pressed={device === d} className={`${SMALL} capitalize ${device === d ? 'border-[#b8860b] bg-[#fbf3d6]' : ''}`} onClick={() => setDevice(d)}>{d}</button>)}
          <span className="text-xs text-slate-500">Live preview of your edits</span>
          {isTemplatePage(page) && <Field label="Preview address" value={address} onChange={setAddress} />}
        </div>
        {previewError && <p role="alert" className="rounded bg-red-50 p-2 text-xs text-red-700">{previewError}</p>}
        <div ref={box} className="overflow-hidden rounded-xl border bg-slate-200" style={{ height: frameHeight }}>
          {!home && !(address.startsWith('/') && !address.includes('[')) ? <p className="p-4 text-sm text-slate-600">Enter a real address for this page, for example {page.replace(/\[[^\]]+\]/g, '1')}.</p>
          : <iframe ref={frame} title={home ? 'Homepage preview' : 'Page preview'} src={home ? '/dashboard/admin/homepage-builder/preview' : `${address}?wb-preview=1`} className="mx-auto block origin-top-left border-0 bg-white"
            style={{ width: WIDTHS[device], height: frameHeight / scale, transform: `scale(${scale})`, marginLeft: Math.max(0, (boxWidth - WIDTHS[device] * scale) / 2) }} />}
        </div>
      </section>
    </div>
  </div>;
}

function SelectedPage() {
  const page = useSearchParams()?.get('page') || '/';
  return <Builder key={page} page={page} />;
}

export default function HomepageBuilderPage() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><Suspense><SelectedPage /></Suspense></DashboardLayout></ProtectedRoute>;
}
