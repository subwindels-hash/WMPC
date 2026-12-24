/**
 * Turns the text a page currently shows into editable sections, so staff can
 * change built-in wording. It reads the rendered page, which keeps the builder
 * from holding a second copy of the content that could fall out of date.
 */
import { newSection, type Section } from './types';

type SectionLink = { label: string; url: string };

interface Block { level: number; eyebrow?: string; title?: string; subtitle?: string; lines: string[]; links: SectionLink[]; image?: { url: string; alt: string } }

const SKIP = '[data-testid^="page-sections"], nav, form, script, style, [aria-hidden="true"]';
const TEXT = 'h1,h2,h3,h4,p,li,dt,dd';
const SAFE_LINK = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+|(mailto|tel):[^\s<>"]+)$/;
const SAFE_IMAGE = /^(\/(?![/\\])|https:\/\/)[^\s\\"'()]*$/;
const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();

/** Bodies longer than a section holds continue in the next one. */
function chunks(lines: string[], max = 3000): string[] {
  const out: string[] = [''];
  for (const line of lines.flatMap((l) => l.match(new RegExp(`[\\s\\S]{1,${max}}`, 'g')) ?? [])) {
    const joined = out[out.length - 1] ? `${out[out.length - 1]}\n\n${line}` : line;
    if (joined.length <= max) out[out.length - 1] = joined;
    else out.push(line);
  }
  return out;
}

export function copyContent(root: Element): Section[] {
  const blocks: Block[] = [];
  let eyebrow: string | undefined;
  const current = () => blocks[blocks.length - 1] ?? blocks[blocks.push({ level: 2, lines: [], links: [] }) - 1]!;

  for (const node of Array.from(root.querySelectorAll(`${TEXT},a,img`))) {
    if (node.closest(SKIP)) continue;
    const tag = node.tagName.toLowerCase();
    if (tag === 'img') {
      const url = node.getAttribute('src') ?? '';
      if (!SAFE_IMAGE.test(url)) continue;
      if (current().image) blocks.push({ level: 2, lines: [], links: [] });
      current().image = { url: url.slice(0, 600), alt: clean(node.getAttribute('alt')).slice(0, 200) };
      continue;
    }
    if (tag === 'a') {
      const url = node.getAttribute('href') ?? '';
      const label = clean(node.textContent).replace(/\s*→$/, '').slice(0, 60);
      const { links } = current();
      if (label && url.length <= 600 && SAFE_LINK.test(url) && links.length < 30 && !links.some((l) => l.url === url)) links.push({ label, url });
      continue;
    }
    // Text inside another text element was already read with its parent.
    if (node.parentElement?.closest(TEXT)) continue;
    const text = clean(node.textContent);
    if (!text) continue;
    if (tag === 'h1' || tag === 'h2') {
      blocks.push({ level: Number(tag[1]), eyebrow: eyebrow?.slice(0, 80), title: text.slice(0, 160), lines: [], links: [] });
      eyebrow = undefined;
      continue;
    }
    // A short line directly above a heading is its eyebrow.
    if (tag === 'p' && text.length <= 80 && /^H[12]$/.test(node.nextElementSibling?.tagName ?? '')) { eyebrow = text; continue; }
    const block = current();
    if (block.level === 1 && !block.subtitle && !block.lines.length && text.length <= 300) block.subtitle = text;
    // An answer stays with its question.
    else if (tag === 'dd' && node.previousElementSibling?.tagName === 'DT' && block.lines.length) block.lines[block.lines.length - 1] += `\n${text}`;
    else block.lines.push(text);
  }

  return blocks.flatMap((block) => chunks(block.lines).map((body, index) => {
    const first = index === 0;
    const settings = {
      ...(first && block.eyebrow ? { eyebrow: block.eyebrow } : {}),
      ...(first && block.title ? { title: block.title } : {}),
      ...(first && block.subtitle ? { subtitle: block.subtitle } : {}),
      ...(body ? { body } : {}),
      ...(first && block.links.length ? { links: block.links } : {}),
    };
    const section = first && block.image
      ? newSection('imageText', { ...settings, imageUrl: block.image.url, alt: block.image.alt })
      : newSection('text', settings, block.level === 1 ? { theme: 'silver', padding: 'lg' } : {});
    return { ...section, placement: 'after' as const };
  })).filter((section) => Object.keys(section.settings).length).slice(0, 40);
}
