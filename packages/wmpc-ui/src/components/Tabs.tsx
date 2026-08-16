import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

/**
 * Controlled tab strip. Active tab uses the --wmpc-primary-600 underline;
 * the strip border uses --wmpc-border.
 */
export function Tabs({ items, activeId, onChange, className }: TabsProps) {
  const active = items.find((i) => i.id === activeId);
  return (
    <div className={cn('wmpc-tabs', className)} style={{ fontFamily: 'var(--wmpc-font-sans)' }}>
      <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--wmpc-border)' }}>
        {items.map((item) => {
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={selected}
              disabled={item.disabled}
              onClick={() => onChange(item.id)}
              style={{
                padding: '8px 14px',
                background: 'none',
                border: 'none',
                cursor: item.disabled ? 'not-allowed' : 'pointer',
                opacity: item.disabled ? 0.4 : selected ? 1 : 0.65,
                fontWeight: selected ? 700 : 500,
                fontSize: 14,
                color: selected ? 'var(--wmpc-primary-600)' : 'var(--wmpc-foreground)',
                borderBottom: selected ? '2px solid var(--wmpc-primary-600)' : '2px solid transparent',
                marginBottom: -1,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div style={{ paddingTop: 14 }}>{active?.content}</div>
    </div>
  );
}
