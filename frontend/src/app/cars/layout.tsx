import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Cars & Vehicles | WMPC Marketplace',
  description: 'Buy and sell new and used vehicles from verified sellers and dealerships on WMPC.',
};

const LINKS: Array<[string, string]> = [['/cars', 'Showroom'], ['/cars/search', 'Search vehicles'], ['/cars/parts', 'Parts & bicycles'], ['/cars/my', 'My vehicle orders'], ['/cars/sell', 'Sell a vehicle'], ['/cars/sell/parts', 'Sell parts & bikes']];

export default function CarsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-silver-50">
      <nav aria-label="Cars and vehicles" className="border-b border-[#c9a227]/50 bg-slate-950">
        <div className="mx-auto flex max-w-7xl gap-5 overflow-x-auto px-4 py-2.5 text-sm font-medium text-silver-200">
          {LINKS.map(([href, text]) => <a key={href} href={href} className="whitespace-nowrap hover:text-[#e3c565]">{text}</a>)}
        </div>
      </nav>
      {children}
    </div>
  );
}
