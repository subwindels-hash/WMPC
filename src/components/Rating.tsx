import { cn } from "@/lib/utils";

function Star({ filled, half }: { filled: boolean; half?: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={cn("h-4 w-4", filled ? "text-flame" : "text-stone-300")}
      fill="currentColor"
    >
      <defs>
        {half && (
          <linearGradient id="half-star">
            <stop offset="50%" stopColor="currentColor" />
            <stop offset="50%" stopColor="#d6d3d1" />
          </linearGradient>
        )}
      </defs>
      <path
        fill={half ? "url(#half-star)" : undefined}
        d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.96a1 1 0 0 0 .95.7h4.17c.97 0 1.37 1.24.59 1.81l-3.37 2.45a1 1 0 0 0-.36 1.12l1.29 3.96c.3.92-.76 1.69-1.54 1.12l-3.37-2.45a1 1 0 0 0-1.18 0l-3.37 2.45c-.78.57-1.84-.2-1.54-1.12l1.29-3.96a1 1 0 0 0-.36-1.12L1.05 9.4c-.78-.57-.38-1.81.59-1.81h4.17a1 1 0 0 0 .95-.7l1.29-3.96Z"
      />
    </svg>
  );
}

export function Rating({
  rating,
  reviewCount,
  className,
}: {
  rating: number;
  reviewCount?: number;
  className?: string;
}) {
  const full = Math.floor(rating);
  const hasHalf = rating - full >= 0.25 && rating - full < 0.75;
  const round = rating - full >= 0.75 ? 1 : 0;

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} filled={i < full + round} half={hasHalf && i === full} />
        ))}
      </span>
      <span className="text-sm font-semibold text-ink">{rating.toFixed(1)}</span>
      {typeof reviewCount === "number" && (
        <span className="text-sm text-ink-soft">
          ({reviewCount.toLocaleString()})
        </span>
      )}
    </span>
  );
}
