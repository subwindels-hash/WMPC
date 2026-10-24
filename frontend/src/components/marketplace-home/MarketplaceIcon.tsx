import type { SVGProps } from 'react';

export type MarketplaceIconName =
  | 'pin' | 'search' | 'camera' | 'mic' | 'heart' | 'cart' | 'user' | 'menu'
  | 'wallet' | 'orders' | 'messages' | 'bell' | 'home' | 'shop' | 'chevronDown'
  | 'chevronRight' | 'chevronLeft' | 'truck' | 'shield' | 'return' | 'support'
  | 'quality' | 'play' | 'star' | 'close' | 'arrowRight' | 'grid' | 'plus' | 'sparkles';

const paths: Record<MarketplaceIconName, React.ReactNode> = {
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  camera: <><path d="M5 7h3l1.5-2h5L16 7h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.5"/></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></>,
  heart: <path d="M20.8 5.8a5.5 5.5 0 0 0-7.8 0L12 6.9l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z"/>,
  cart: <><path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L20 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  wallet: <><path d="M4 6h14a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h11"/><path d="M15 11h6v4h-6a2 2 0 0 1 0-4Z"/></>,
  orders: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h4"/></>,
  messages: <><path d="M4 5h16v12H8l-4 4V5Z"/><path d="M8 10h8M8 14h5"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/></>,
  shop: <><path d="M4 10v11h16V10M3 4h18l-2 6H5L3 4Z"/><path d="M9 14h6"/></>,
  chevronDown: <path d="m6 9 6 6 6-6"/>, chevronRight: <path d="m9 18 6-6-6-6"/>, chevronLeft: <path d="m15 18-6-6 6-6"/>,
  truck: <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>,
  shield: <><path d="M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5l-8-3Z"/><path d="m9 12 2 2 4-5"/></>,
  return: <><path d="M9 7 4 12l5 5"/><path d="M20 17v-2a3 3 0 0 0-3-3H4"/><path d="M15 4h5v5"/></>,
  support: <><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14H2v5h4v-5H4ZM20 14h2v5h-4v-5h2ZM18 19c0 2-2 3-5 3"/></>,
  quality: <><circle cx="12" cy="9" r="6"/><path d="m8 14-2 8 6-3 6 3-2-8M9 9l2 2 4-4"/></>,
  play: <path d="m9 7 9 5-9 5V7Z"/>,
  star: <path d="m12 2 3 6 7 .9-5 4.8 1.4 6.8L12 17l-6.4 3.5L7 13.7 2 9l7-.9 3-6Z"/>,
  close: <path d="M6 6l12 12M18 6 6 18"/>, arrowRight: <path d="M5 12h14m-5-5 5 5-5 5"/>,
  grid: <><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  sparkles: <><path d="m12 3 1.35 4.15L17.5 8.5l-4.15 1.35L12 14l-1.35-4.15L6.5 8.5l4.15-1.35L12 3Z"/><path d="m19 14 .75 2.25L22 17l-2.25.75L19 20l-.75-2.25L16 17l2.25-.75L19 14ZM5 14l.65 1.85L7.5 16.5l-1.85.65L5 19l-.65-1.85L2.5 16.5l1.85-.65L5 14Z"/></>,
};

export default function MarketplaceIcon({ name, className = 'h-5 w-5', ...props }: { name: MarketplaceIconName; className?: string } & SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>{paths[name]}</svg>;
}
