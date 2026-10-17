'use client';
import { useState } from 'react';
import styles from './marketplace.module.css';
export default function ShareProduct({ name }: { name: string }) {
  const [message, setMessage] = useState('');
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: name, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setMessage('Link copied'); }
    } catch { setMessage('Copy the product URL from your browser to share it.'); }
  }
  return <span className="inline-flex flex-wrap items-center gap-2"><button className={styles.secondary} onClick={share}>Share product</button><span role="status" className="text-xs text-neutral-500">{message}</span></span>;
}
