import { ReactNode } from 'react';
import styles from '@/components/marketplace/marketplace.module.css';

interface CardProps {
  children: ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
}

export default function Card({ children, className = '', title, subtitle }: CardProps) {
  return (
    <div className={`${styles.frame} ${className}`}>
      {(title || subtitle) && (
        <div className="px-4 py-3 border-b border-neutral-200">
          {title && <h3 className="text-base font-semibold text-gray-900">{title}</h3>}
          {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
}
