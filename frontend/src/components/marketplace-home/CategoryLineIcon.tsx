import type { SVGProps } from 'react';
import type { CategoryLineIconName } from '@/lib/categoryLineIcon';

/**
 * Stroked line icons for catalog categories. Emoji glyphs rendered
 * inconsistently (and not at all in some font stacks), so the sidebar draws
 * these instead. Inherits `currentColor` and sizes from `className`.
 */
const paths: Record<CategoryLineIconName, React.ReactNode> = {
  plug: <><path d="M9 3v5M15 3v5"/><path d="M6 8h12v3a6 6 0 0 1-6 6 6 6 0 0 1-6-6V8Z"/><path d="M12 17v4"/></>,
  palette: <><path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2s-.6-2-.6-2.8c0-.8.7-1.2 1.6-1.2H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9Z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10" r="1"/></>,
  car: <><path d="M4 16v-3l2-5h12l2 5v3"/><path d="M4 16h16v3h-3v-3M7 19v-3H4v3"/><path d="M6 13h12"/><circle cx="7.5" cy="16" r="1"/><circle cx="16.5" cy="16" r="1"/></>,
  blocks: <><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><rect x="8" y="3" width="8" height="8" rx="1"/></>,
  bottle: <><path d="M10 3h4v2h-4z"/><path d="M9 5h6l1 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l1-3Z"/><path d="M8 11h8M8 15h8"/></>,
  bag: <><path d="M4 8h16l-1.5 12h-13L4 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
  beauty: <><path d="M9 9h6v10a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V9Z"/><path d="M10 9V5l4-2v6"/><path d="M9 14h6"/></>,
  book: <><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Z"/><path d="M5 17h13"/><path d="M9 4v13"/></>,
  download: <><path d="M12 3v10"/><path d="m8 10 4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></>,
  monitor: <><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></>,
  solar: <><circle cx="12" cy="8" r="3"/><path d="M12 2v1M12 13v1M6 8H5M19 8h-1M8 4 7 3M16 4l1-1"/><path d="M5 17h14l1 4H4l1-4Z"/></>,
  shirt: <><path d="M9 3 4 6l2 4 1-.5V21h10V9.5l1 .5 2-4-5-3-3 2-3-2Z"/></>,
  utensils: <><path d="M7 3v8a2 2 0 0 0 4 0V3"/><path d="M9 11v10"/><path d="M17 3c-1.5 1-2 3-2 5s.5 3 2 3v10"/></>,
  leaf: <><path d="M5 19C4 12 8 5 19 5c0 11-7 14-14 14Z"/><path d="M12 12c-2 2-3 4-3 7"/></>,
  gift: <><rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12"/><path d="M12 9C9 9 7 8 7 6.5S9 4 12 9c3-5 5-3.5 5-2.5S15 9 12 9Z"/></>,
  basket: <><path d="M3 9h18l-2 11H5L3 9Z"/><path d="m8 9 3-6M16 9l-3-6"/><path d="M9 13v4M15 13v4"/></>,
  health: <><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9Z"/><path d="M8.5 12h2l1-2 1.5 3 1-1h2"/></>,
  home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10"/><path d="M10 21v-6h4v6"/></>,
  factory: <><path d="M3 21V10l5 3V10l5 3V10l5 3V21H3Z"/><path d="M6 21v-4M11 21v-4M16 21v-4"/><path d="M18 10V4h3v6"/></>,
  pot: <><path d="M5 9h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9Z"/><path d="M3 9h18"/><path d="M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  music: <><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></>,
  paw: <><circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3 0-5 2.4-5 4.6C7 19 9 20 12 20s5-1 5-3.4C17 14.4 15 12 12 12Z"/></>,
  building: <><path d="M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17"/><path d="M15 9h3a1 1 0 0 1 1 1v11"/><path d="M8 7h4M8 11h4M8 15h4M3 21h18"/></>,
  bookOpen: <><path d="M12 6C9.5 4.5 6.5 4 4 4v14c2.5 0 5.5.5 8 2 2.5-1.5 5.5-2 8-2V4c-2.5 0-5.5.5-8 2Z"/><path d="M12 6v14"/></>,
  shield: <><path d="M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5l-8-3Z"/><path d="m9 12 2 2 4-5"/></>,
  tools: <><path d="M14 6a3.5 3.5 0 0 1 5 3l-9 9-3 3-3-3 3-3 9-9"/><path d="m6 6 4 4"/><path d="M4 4l3 1-2 2-1-3Z"/></>,
  shoe: <><path d="M3 16v-5h4l3 2h5c3 0 6 1 6 3v2H3v-2Z"/><path d="M7 11v5M11 13v3"/></>,
  ball: <><circle cx="12" cy="12" r="9"/><path d="m12 7 3.5 2.5-1.3 4.2H9.8L8.5 9.5 12 7Z"/><path d="M12 3v4M4 10l4.5-.5M20 10l-4.5-.5M7 20l2.8-6M17 20l-2.8-6"/></>,
  plane: <><path d="M3 13l18-7-4 15-4-6-6-2Z"/><path d="m13 15-3 4v-5"/></>,
  watch: <><circle cx="12" cy="12" r="5"/><path d="M12 9.5V12l1.8 1"/><path d="M9 7l.5-4h5L15 7M9 17l.5 4h5l.5-4"/></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></>,
  laptop: <><rect x="5" y="5" width="14" height="10" rx="1"/><path d="M3 19h18l-1-4H4l-1 4Z"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/></>,
  tag: <><path d="M3 12V4h8l9 9-8 8-9-9Z"/><circle cx="7.5" cy="7.5" r="1.5"/></>,
};

export default function CategoryLineIcon({
  name,
  className = 'h-4 w-4',
  ...props
}: { name: CategoryLineIconName; className?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
