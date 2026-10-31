import Link from 'next/link';

type ServiceItem = { label: string; icon: string; query: string };
type ServiceGroup = { title: string; items: ServiceItem[] };

/** Each link opens a search for that service, so nothing is invented beyond the catalogue. */
export const PROFESSIONAL_SERVICE_GROUPS: ServiceGroup[] = [
  {
    title: 'Repairs',
    items: [
      { label: 'AC repair', icon: '❄️', query: 'AC repairer' },
      { label: 'Phone repair', icon: '📱', query: 'phone repairer' },
      { label: 'Laptop repair', icon: '💻', query: 'laptop repair' },
      { label: 'Generator repair', icon: '🔌', query: 'generator repair' },
      { label: 'Fridge repair', icon: '🧊', query: 'fridge repair' },
      { label: 'Washing machine repair', icon: '🧺', query: 'washing machine repair' },
    ],
  },
  {
    title: 'Home services',
    items: [
      { label: 'Electrician', icon: '💡', query: 'electrician' },
      { label: 'Plumbing', icon: '🚰', query: 'plumber' },
      { label: 'Home cleaning', icon: '🧹', query: 'home cleaning' },
      { label: 'Painting', icon: '🖌️', query: 'painter' },
      { label: 'Carpentry', icon: '🪚', query: 'carpenter' },
      { label: 'Moving & delivery', icon: '🚚', query: 'movers' },
    ],
  },
  {
    title: 'Tech & digital',
    items: [
      { label: 'Web design', icon: '🖥️', query: 'web designer' },
      { label: 'Graphic design', icon: '🎨', query: 'graphic designer' },
      { label: 'IT support', icon: '🛠️', query: 'IT support' },
      { label: 'CCTV installation', icon: '📷', query: 'CCTV installation' },
      { label: 'Social media management', icon: '📣', query: 'social media manager' },
      { label: 'Photography', icon: '📸', query: 'photographer' },
    ],
  },
  {
    title: 'Business & legal',
    items: [
      { label: 'CAC company registration', icon: '🏢', query: 'CAC registration' },
      { label: 'Trademark registration', icon: '™️', query: 'trademark registration' },
      { label: 'Bookkeeping & tax', icon: '🧾', query: 'bookkeeping tax' },
      { label: 'Legal advice', icon: '⚖️', query: 'lawyer' },
    ],
  },
];

export default function ProfessionalServices() {
  return (
    <section aria-label="Professional services" className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
          <span className="text-sm font-extrabold text-slate-900">Professional services</span>
          <span aria-hidden="true" className="text-xs font-bold text-primary-700 transition group-open:rotate-180">▾</span>
        </summary>
        <p className="mt-2 text-xs text-slate-500">Find a trusted professional for the job, from AC and phone repairs to design and legal work.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PROFESSIONAL_SERVICE_GROUPS.map(group => (
            <div key={group.title}>
              <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{group.title}</h3>
              <ul className="mt-2 space-y-1">
                {group.items.map(item => (
                  <li key={item.label}>
                    <Link href={`/search?q=${encodeURIComponent(item.query)}&entityType=service`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB] hover:text-primary-800">
                      <span aria-hidden="true">{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-2 rounded-lg border border-[#A8B0BA] bg-[#E5E7EB] p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-semibold text-slate-700">Do you offer a professional service? Register as a vendor and list the services you render.</p>
          <span className="flex shrink-0 flex-wrap gap-2">
            <Link href="/professional-services" className="rounded-lg border border-primary-700 bg-white px-3 py-1.5 text-center text-xs font-bold text-primary-800 hover:bg-primary-50">Browse all services</Link>
            <Link href="/vendor/register?vendorType=SERVICE" className="rounded-lg bg-primary-700 px-3 py-1.5 text-center text-xs font-bold text-white hover:bg-primary-800">Register as a service provider</Link>
          </span>
        </div>
      </details>
    </section>
  );
}
