import Link from 'next/link';
import styles from './marketplace.module.css';
export default function PurchaseProgress({ step }: { step: 'cart' | 'checkout' }) {
  return <nav aria-label="Purchase progress" className={styles.progress}><Link href="/cart" aria-current={step === 'cart' ? 'step' : undefined}>1 · Shopping cart</Link><span aria-hidden="true">→</span><Link href="/checkout" aria-current={step === 'checkout' ? 'step' : undefined}>2 · Address, review & payment</Link><span aria-hidden="true">→</span><span>3 · Order confirmation</span></nav>;
}
