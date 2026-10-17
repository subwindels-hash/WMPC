'use client';
import { useState, type ReactNode } from 'react';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import styles from '@/components/marketplace/marketplace.module.css';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className={`${styles.marketplace} min-h-screen`}>
    <Navbar />
    <div className="border-b border-neutral-200 bg-white px-4 py-2 lg:hidden"><button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="workspace-navigation" className={styles.secondary}>☰ Workspace navigation</button></div>
    <div className="mx-auto flex max-w-[1600px] flex-col lg:flex-row"><div id="workspace-navigation" className={`${open ? 'block' : 'hidden'} shrink-0 lg:block`}><Sidebar onNavigate={() => setOpen(false)} /></div><main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-7">{children}</main></div>
  </div>;
}
