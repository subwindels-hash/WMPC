"use client";

import { cn } from "@/lib/utils";

export function QuantityPicker({
  value,
  onChange,
  max = 99,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  max?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-stone-300 bg-white",
        className
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(1, value - 1))}
        className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-medium text-ink-soft transition hover:bg-stone-100 hover:text-ink disabled:opacity-40"
        disabled={value <= 1}
      >
        −
      </button>
      <span
        className="w-8 text-center text-sm font-semibold tabular-nums"
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-medium text-ink-soft transition hover:bg-stone-100 hover:text-ink disabled:opacity-40"
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}
