import Image from 'next/image';
import Link from 'next/link';

export default function BrandLogo({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  return <Link href="/" aria-label="WINDELS Marketplace Community home" className={`flex items-center gap-2 ${className}`}>
    <Image src="/brand/windels-logo.png" alt="WINDELS Marketplace Community logo" width={compact ? 38 : 48} height={compact ? 38 : 48} className="rounded-full" priority/>
    <span className="min-w-0"><strong className={`block truncate font-extrabold tracking-tight text-slate-900 ${compact ? 'text-base' : 'text-xl'}`}>WINDELS<span className="text-violet-700"> Marketplace</span></strong>{!compact && <span className="block text-[10px] font-medium tracking-wide text-slate-500">Shop. Sell. Succeed.</span>}</span>
  </Link>;
}
