'use client';

/**
 * Slider & Carousel Manager. Saved sliders are website builder documents, so
 * drafts, publishing, scheduling, history and permissions are the builder's own.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { clearPublicDataCache } from '@/lib/publicDataCache';
import { formatDate } from '@/lib/constants';
import { pageName, WEBSITE_PAGES } from '@/lib/websitePages';
import type { Device } from '@/components/homepage-builder/types';
import { Check, errorMessage, Field, INPUT, Select, SMALL } from '@/components/homepage-builder/fields';
import { fromLocal } from '@/components/homepage-builder/SectionInspector';
import SliderView, { type MoveBlock } from './SliderView';
import SlideEditor, { Range } from './SlideEditor';
import { newSlide, newSlideId, newSlider, newSliderKey, previewSlider, slideState, type Placement, type Slide, type Slider, type SliderDisplay, type SliderSummary } from './types';

const BASE = '/admin/homepage-builder';
const DEVICES: Array<[Device, string, number]> = [['desktop', 'Desktop', 1280], ['tablet', 'Tablet', 834], ['mobile', 'Phone', 390]];
const PRIMARY = 'rounded-lg bg-[#8c6908] px-4 py-2 text-sm font-bold text-white disabled:opacity-40';

/** The places asked for most. Each entry may cover more than one address. */
const PRESETS: Array<[string, string[]]> = [
  ['All public pages (global)', ['*']],
  ['Homepage', ['/']],
  ['Marketplace (all products)', ['/products']],
  ['Category directory', ['/categories']],
  ['Search results', ['/search']],
  ['Vendor storefronts', ['/stores/[vendorId]', '/s/[store]/[[...slug]]']],
  ['Deals', ['/deals']],
];

const placeName = (page: string) => PRESETS.find(([, pages]) => pages.includes(page))?.[0] ?? (page.includes('?') ? page : `${pageName(page)} (${page})`);

interface State { draft: Slider; revision: number; published: boolean; hasUnpublishedChanges: boolean; schedule: { publishAt: string; revertAt: string | null } | null; canPublish: boolean }
interface Version { id: number; version: number; label: string | null; createdAt: string; by: string | null }

/** Shows the slider at a real screen width, scaled down to fit the editor. */
function Preview({ slider, sliderKey, device, show, onMove }: { slider: Slider; sliderKey: string; device: Device; show?: string; onMove: MoveBlock }) {
  const box = useRef<HTMLDivElement>(null);
  const width = DEVICES.find(([d]) => d === device)![2];
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);
  const shown = previewSlider(sliderKey, slider);
  const height = slider.display.height[device] + slider.display.spacing * 2;
  return <div ref={box} data-testid="slider-preview" className="overflow-hidden rounded-xl bg-slate-200">
    <div style={{ height: shown.slides.length ? height * scale : undefined }}>
      <div className="mx-auto origin-top-left" style={{ width, transform: `scale(${scale})`, marginLeft: scale < 1 ? 0 : 'auto' }}>
        {shown.slides.length
          ? <SliderView key={device} slider={shown} device={device} show={show} onMove={onMove} />
          : <p className="p-6 text-sm text-slate-600">No live slides. Visitors would see nothing here.</p>}
      </div>
    </div>
    {slider.display.hideOn[device] && <p className="bg-amber-100 p-2 text-xs font-bold text-amber-900">Hidden on this screen size.</p>}
  </div>;
}

function DisplaySettings({ display, device, onChange }: { display: SliderDisplay; device: Device; onChange: (patch: Partial<SliderDisplay>) => void }) {
  const each = (field: 'height' | 'perView', value: number) => onChange({ [field]: { ...display[field], [device]: value } });
  return <div className="grid gap-3 md:grid-cols-2">
    <Check label="Slide automatically" checked={display.autoplay} onChange={(autoplay) => onChange({ autoplay })} />
    <Check label="Pause while the pointer is over it" checked={display.pauseOnHover} onChange={(pauseOnHover) => onChange({ pauseOnHover })} />
    <Check label="Navigation arrows" checked={display.arrows} onChange={(arrows) => onChange({ arrows })} />
    <Check label="Pagination dots" checked={display.dots} onChange={(dots) => onChange({ dots })} />
    <Check label="Touch and swipe" checked={display.swipe} onChange={(swipe) => onChange({ swipe })} />
    <Check label="Loop endlessly" checked={display.loop} onChange={(loop) => onChange({ loop })} />
    <Range label="Seconds per slide" min={2} max={60} value={display.seconds} onChange={(seconds) => onChange({ seconds })} />
    <Range label="Transition speed" unit=" ms" min={0} max={3000} step={100} value={display.speed} onChange={(speed) => onChange({ speed })} />
    <Select label="Transition" value={display.transition} options={[['slide', 'Slide'], ['fade', 'Fade (one slide at a time)']]} onChange={(v) => onChange({ transition: v as SliderDisplay['transition'] })} />
    <Select label="Text animation" value={display.animation} options={[['none', 'None'], ['fade', 'Fade in'], ['rise', 'Rise'], ['zoom', 'Zoom']]} onChange={(v) => onChange({ animation: v as SliderDisplay['animation'] })} />
    <Range label={`Height on ${device}`} unit=" px" min={100} max={900} step={10} value={display.height[device]} onChange={(v) => each('height', v)} />
    <Range label={`Slides side by side on ${device}`} min={1} max={6} value={display.perView[device]} onChange={(v) => each('perView', v)} />
    <Range label="Maximum width (0 = full page)" unit=" px" min={0} max={2400} step={20} value={display.maxWidth} onChange={(maxWidth) => onChange({ maxWidth })} />
    <Range label="Gap between slides" unit=" px" min={0} max={48} value={display.gap} onChange={(gap) => onChange({ gap })} />
    <Range label="Rounded corners" unit=" px" min={0} max={60} value={display.radius} onChange={(radius) => onChange({ radius })} />
    <Range label="Space above and below" unit=" px" min={0} max={80} value={display.spacing} onChange={(spacing) => onChange({ spacing })} />
    <Check label={`Show on ${device}`} checked={!display.hideOn[device]} onChange={(on) => onChange({ hideOn: { ...display.hideOn, [device]: !on } })} />
  </div>;
}

function Placements({ placements, landing, onChange }: { placements: Placement[]; landing: string[]; onChange: (placements: Placement[]) => void }) {
  const [custom, setCustom] = useState('');
  const [categories, setCategories] = useState<Array<{ slug: string; name: string }>>([]);
  useEffect(() => {
    api.get('/products/categories').then((res) => setCategories(Array.isArray(res.data?.data) ? res.data.data : [])).catch(() => undefined);
  }, []);
  const add = (...pages: string[]) => onChange([...placements, ...pages.filter((p) => p && !placements.some((x) => x.page === p)).map((page) => ({ page, position: 'top' as const }))]);

  return <div className="space-y-3">
    <p className="text-xs text-slate-500">Changes here take effect when you publish. A slider can also be placed inside a layout with the “Saved slider or carousel” section in the Homepage or Page Builder.</p>
    <div className="flex flex-wrap gap-2">
      {PRESETS.map(([label, pages]) => <button key={label} type="button" className={SMALL} disabled={pages.every((p) => placements.some((x) => x.page === p))} onClick={() => add(...pages)}>+ {label}</button>)}
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      <Select label="A product category" value="" options={[['', 'Choose a category…'], ...categories.map((c): [string, string] => [c.slug, c.name])]} onChange={(slug) => slug && add(`/products?category=${slug}`)} />
      <Select label="Any website page" value="" options={[['', 'Choose a page…'], ...[...landing, ...WEBSITE_PAGES].map((p): [string, string] => [p, `${pageName(p)} (${p})`])]} onChange={add} />
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(custom.trim()); setCustom(''); }}>
        <Field label="An exact address, e.g. /stores/12" value={custom} maxLength={160} onChange={setCustom} />
        <button type="submit" className={SMALL}>Add</button>
      </form>
    </div>
    <ul className="space-y-2">
      {placements.map((placement, i) => <li key={placement.page} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs">
        <span className="flex-1 font-semibold">{placeName(placement.page)}</span>
        <select aria-label={`Position on ${placement.page}`} className="rounded border border-slate-300 bg-white px-2 py-1" value={placement.position} onChange={(e) => onChange(placements.map((p, x) => (x === i ? { ...p, position: e.target.value as Placement['position'] } : p)))}>
          <option value="top">Top of the page</option><option value="bottom">Bottom of the page</option>
        </select>
        <button type="button" className="font-bold text-rose-700" aria-label={`Remove ${placement.page}`} onClick={() => onChange(placements.filter((_, x) => x !== i))}>✕</button>
      </li>)}
      {!placements.length && <li className="text-xs text-slate-500">Not assigned to any page yet.</li>}
    </ul>
  </div>;
}

export default function SliderManager() {
  const [list, setList] = useState<SliderSummary[] | null>(null);
  const [landing, setLanding] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [state, setState] = useState<State | null>(null);
  const [slider, setSlider] = useState<Slider | null>(null);
  const [slideId, setSlideId] = useState('');
  const [device, setDevice] = useState<Device>('desktop');
  const [tab, setTab] = useState<'slides' | 'display' | 'pages'>('slides');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [schedule, setSchedule] = useState({ publishAt: '', revertAt: '' });
  const [name, setName] = useState('');
  const dragged = useRef<number | null>(null);

  const loadList = useCallback(async () => {
    try {
      setList((await api.get(BASE, { params: { list: 'sliders' } })).data.data);
      setError('');
    } catch (e) { setError(errorMessage(e)); }
  }, []);
  useEffect(() => {
    void loadList();
    api.get(BASE, { params: { list: 'pages' } })
      .then((res) => setLanding((res.data.data ?? []).map((p: { page: string }) => p.page).filter((p: string) => p.startsWith('/pages/'))))
      .catch(() => undefined);
  }, [loadList]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const open = useCallback(async (next: string, keepSlide = false) => {
    try {
      const data: State = (await api.get(BASE, { params: { page: next } })).data.data;
      setKey(next); setState(data); setSlider(data.draft); setDirty(false); setVersions(null);
      if (!keepSlide) setSlideId(data.draft.slides[0]?.id ?? '');
    } catch (e) { toast.error(errorMessage(e)); }
  }, []);

  const change = (patch: Partial<Slider>) => { setSlider((old) => (old ? { ...old, ...patch } : old)); setDirty(true); };
  const slides = slider?.slides ?? [];
  const current = slides.find((s) => s.id === slideId) ?? slides[0];
  const edit = (next: Slide) => change({ slides: slides.map((s) => (s.id === next.id ? next : s)) });
  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    const next = [...slides];
    next.splice(to, 0, ...next.splice(from, 1));
    change({ slides: next });
  };
  const moveBlock: MoveBlock = (id, block, to) => {
    setSlider((old) => old && {
      ...old,
      slides: old.slides.map((s) => {
        if (s.id !== id) return s;
        if (block === 'text') return { ...s, textPosition: { ...s.textPosition, [device]: to } };
        return s.buttonPosition ? { ...s, buttonPosition: { ...s.buttonPosition, [device]: to } } : s;
      }),
    });
    setSlideId(id);
    setDirty(true);
  };

  /** Runs one server action, then reloads what it may have changed. */
  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      clearPublicDataCache();
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally { setBusy(false); }
  }
  const params = { params: { page: key } };
  const save = async (): Promise<number> => {
    if (!dirty) return state!.revision;
    const saved = (await api.put(`${BASE}/draft`, { layout: slider, revision: state!.revision }, params)).data.data;
    setState((old) => old && { ...old, revision: saved.revision, hasUnpublishedChanges: true });
    setSlider(saved.layout);
    setDirty(false);
    return saved.revision;
  };
  const refresh = async () => { await open(key, true); await loadList(); };

  async function create(title: string, from?: Slider) {
    if (dirty && !window.confirm('Discard the changes you have not saved?')) return;
    const next = newSliderKey();
    const layout = from
      // A copy starts unassigned, so it cannot appear anywhere by surprise.
      ? { ...from, name: title, placements: [], slides: from.slides.map((s) => ({ ...s, id: newSlideId() })) }
      : newSlider(title);
    if (await act(() => api.put(`${BASE}/draft`, { layout, revision: 0 }, { params: { page: next } }), from ? 'Slider duplicated' : 'Slider created')) {
      setName('');
      await loadList();
      await open(next);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${slider?.name}”? It will disappear from the website.`)) return;
    if (await act(() => api.post(`${BASE}/unpublish`, { remove: true }, params), 'Slider deleted')) {
      setKey(''); setState(null); setSlider(null); setDirty(false);
      await loadList();
    }
  }

  if (error) return <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800">{error}</p>;

  return <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
    <aside className="space-y-3">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create(name.trim()); }}>
        <label className="block text-xs font-semibold text-slate-700">New slider or carousel
          <input className={INPUT} value={name} maxLength={80} placeholder="e.g. Christmas sale" onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className={PRIMARY} disabled={busy || !name.trim()}>Create</button>
      </form>
      <ul className="space-y-1" aria-label="Saved sliders">
        {list?.map((item) => <li key={item.key}>
          <button type="button" aria-current={item.key === key} onClick={() => { if (!dirty || window.confirm('Discard the changes you have not saved?')) void open(item.key); }}
            className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${item.key === key ? 'border-[#b8860b] bg-amber-50' : 'border-slate-200 bg-white'}`}>
            <span className="block truncate font-bold">{item.name}</span>
            <span className="block text-xs text-slate-500">
              {item.slides} slide{item.slides === 1 ? '' : 's'} · {item.published ? (item.hasUnpublishedChanges ? 'Published, has changes' : 'Published') : 'Draft'}{item.scheduled ? ' · Scheduled' : ''}
            </span>
          </button>
        </li>)}
        {list && !list.length && <li className="text-xs text-slate-500">No sliders yet.</li>}
      </ul>
    </aside>

    {!slider || !state ? <p className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-600">Create a slider or choose one to edit.</p> : <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1"><Field label="Slider name" value={slider.name} maxLength={80} onChange={(value) => change({ name: value })} /></div>
        <button type="button" className={SMALL} disabled={busy || !dirty} onClick={() => void act(async () => { await save(); await loadList(); }, 'Draft saved')}>Save draft</button>
        {state.canPublish && <button type="button" className={PRIMARY} disabled={busy} onClick={() => void act(async () => { await api.post(`${BASE}/publish`, { revision: await save() }, params); await refresh(); }, 'Slider published')}>Publish</button>}
        {state.canPublish && state.published && <button type="button" className={SMALL} disabled={busy} onClick={() => void act(async () => { await api.post(`${BASE}/unpublish`, {}, params); await refresh(); }, 'Slider taken off the website')}>Unpublish</button>}
        <button type="button" className={SMALL} disabled={busy} onClick={() => void create(`${slider.name} copy`.slice(0, 80), slider)}>Duplicate</button>
        {state.canPublish && <button type="button" className={`${SMALL} text-rose-700`} disabled={busy} onClick={() => void remove()}>Delete</button>}
      </div>
      <p role="status" className="text-xs text-slate-600">{dirty ? 'Changes not saved.' : state.published && !state.hasUnpublishedChanges ? 'Published and up to date.' : state.published ? 'Saved. Visitors still see the last published version.' : 'Draft. Visitors cannot see it.'}</p>

      <div role="group" aria-label="Preview size" className="flex gap-2">
        {DEVICES.map(([d, label]) => <button key={d} type="button" aria-pressed={device === d} className={`${SMALL} ${device === d ? 'border-[#b8860b] bg-amber-50' : ''}`} onClick={() => setDevice(d)}>{label}</button>)}
      </div>
      <Preview slider={slider} sliderKey={key} device={device} show={current?.id} onMove={moveBlock} />

      <div role="tablist" className="flex gap-2 border-b border-slate-200">
        {([['slides', 'Slides'], ['display', 'Display and behaviour'], ['pages', 'Pages']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
          className={`px-3 py-2 text-sm font-bold ${tab === id ? 'border-b-2 border-[#b8860b]' : 'text-slate-500'}`}>{label}</button>)}
      </div>

      {tab === 'slides' && <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)]">
        <div className="space-y-2">
          <p className="text-xs text-slate-500">Drag to reorder. A higher priority is shown before this order.</p>
          <ol className="space-y-2" aria-label="Slides">
            {slides.map((slide, i) => <li key={slide.id} draggable onDragStart={() => { dragged.current = i; }} onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); if (dragged.current !== null) moveSlide(dragged.current, i); dragged.current = null; }}
              className={`cursor-grab rounded-lg border p-2 text-xs ${slide.id === current?.id ? 'border-[#b8860b] bg-amber-50' : 'border-slate-200 bg-white'}`}>
              <button type="button" className="block w-full truncate text-left font-bold" onClick={() => setSlideId(slide.id)}>{i + 1}. {slide.heading || 'Untitled slide'}</button>
              <span className="text-slate-500">{slideState(slide)}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                <button type="button" className={SMALL} aria-label={`Move slide ${i + 1} up`} disabled={i === 0} onClick={() => moveSlide(i, i - 1)}>↑</button>
                <button type="button" className={SMALL} aria-label={`Move slide ${i + 1} down`} disabled={i === slides.length - 1} onClick={() => moveSlide(i, i + 1)}>↓</button>
                <button type="button" className={SMALL} aria-label={`Duplicate slide ${i + 1}`} disabled={slides.length >= 100}
                  onClick={() => { const copy = { ...slide, id: newSlideId() }; change({ slides: [...slides.slice(0, i + 1), copy, ...slides.slice(i + 1)] }); setSlideId(copy.id); }}>Copy</button>
                <button type="button" className={`${SMALL} text-rose-700`} aria-label={`Delete slide ${i + 1}`} onClick={() => change({ slides: slides.filter((s) => s.id !== slide.id) })}>Delete</button>
              </span>
            </li>)}
          </ol>
          <button type="button" className={SMALL} disabled={slides.length >= 100} onClick={() => { const slide = newSlide(); change({ slides: [...slides, slide] }); setSlideId(slide.id); }}>+ Add slide</button>
        </div>
        {current ? <SlideEditor key={current.id} slide={current} device={device} onChange={edit} /> : <p className="text-sm text-slate-600">Add a slide to begin.</p>}
      </div>}
      {tab === 'display' && <DisplaySettings display={slider.display} device={device} onChange={(patch) => change({ display: { ...slider.display, ...patch } })} />}
      {tab === 'pages' && <Placements placements={slider.placements} landing={landing} onChange={(placements) => change({ placements })} />}

      {state.canPublish && <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-xs font-black">Publish later</legend>
        {state.schedule ? <p className="text-xs">Publishes {formatDate(state.schedule.publishAt)}{state.schedule.revertAt ? `, and goes back ${formatDate(state.schedule.revertAt)}` : ''}.{' '}
          <button type="button" className={SMALL} disabled={busy} onClick={() => void act(async () => { await api.delete(`${BASE}/schedule`, params); await refresh(); }, 'Schedule cancelled')}>Cancel schedule</button></p>
          : <div className="flex flex-wrap items-end gap-2">
            <Field label="Publish at" type="datetime-local" value={schedule.publishAt} onChange={(publishAt) => setSchedule({ ...schedule, publishAt })} />
            <Field label="Go back at (optional)" type="datetime-local" value={schedule.revertAt} onChange={(revertAt) => setSchedule({ ...schedule, revertAt })} />
            <button type="button" className={SMALL} disabled={busy || !schedule.publishAt} onClick={() => void act(async () => {
              const revision = await save();
              await api.post(`${BASE}/schedule`, { publishAt: fromLocal(schedule.publishAt), revertAt: schedule.revertAt ? fromLocal(schedule.revertAt) : null, revision }, params);
              await refresh();
            }, 'Scheduled')}>Schedule</button>
          </div>}
      </fieldset>}

      <div className="space-y-2">
        <button type="button" className={SMALL} onClick={() => void api.get(`${BASE}/versions`, params).then((res) => setVersions(res.data.data)).catch((e) => toast.error(errorMessage(e)))}>Version history</button>
        {versions && <ul className="space-y-1">
          {versions.map((v) => <li key={v.id} className="flex flex-wrap items-center gap-2 rounded bg-slate-100 px-3 py-1.5 text-xs">
            <span className="flex-1">Version {v.version} · {formatDate(v.createdAt)}{v.by ? ` · ${v.by}` : ''}{v.label ? ` · ${v.label}` : ''}</span>
            <button type="button" className={SMALL} disabled={busy} onClick={() => void act(async () => { await api.post(`${BASE}/versions/${v.id}/restore`, {}, params); await refresh(); }, 'Restored to draft')}>Restore to draft</button>
            {state.canPublish && <button type="button" className={SMALL} disabled={busy} onClick={() => void act(async () => { await api.post(`${BASE}/versions/${v.id}/restore`, { publish: true }, params); await refresh(); }, 'Restored and published')}>Restore and publish</button>}
          </li>)}
          {!versions.length && <li className="text-xs text-slate-500">Nothing published yet.</li>}
        </ul>}
      </div>
    </section>}
  </div>;
}
