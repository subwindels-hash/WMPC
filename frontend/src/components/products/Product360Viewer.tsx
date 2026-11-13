'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/**
 * Turntable view over the vendor's own 360 frames (ordered by `position`).
 * Drag across the frame, or use the arrow keys, to turn the product. It shows
 * exactly the frames the vendor uploaded; nothing is generated or assumed.
 */
export default function Product360Viewer({ frames, alt, onExit }: { frames: string[]; alt: string; onExit?: () => void }) {
  const count = frames.length;
  const [index, setIndex] = useState(0);
  const drag = useRef<{ startX: number; startIndex: number } | null>(null);
  // Pixels of drag needed to advance one frame: a full-width sweep turns the product once.
  const stepPx = (width: number) => Math.max(8, width / Math.max(count, 1));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { startX: event.clientX, startIndex: index };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const steps = Math.trunc((event.clientX - drag.current.startX) / stepPx(event.currentTarget.clientWidth || 360));
    const next = (((drag.current.startIndex - steps) % count) + count) % count;
    setIndex(next);
  };
  const endDrag = () => { drag.current = null; };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); setIndex(i => (i + 1) % count); }
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); setIndex(i => (i - 1 + count) % count); }
    else if (event.key === 'Home') { event.preventDefault(); setIndex(0); }
    else if (event.key === 'End') { event.preventDefault(); setIndex(count - 1); }
  };

  if (count === 0) return null;

  return (
    <div className="relative">
      <div
        role="slider"
        tabIndex={0}
        aria-label={`360° view of ${alt}. Drag or use arrow keys to turn.`}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={index + 1}
        aria-valuetext={`Frame ${index + 1} of ${count}`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        data-testid="product-360-viewer"
        className="relative aspect-square w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-md bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007185] active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- vendor frames are shown exactly as uploaded */}
        <img src={frames[index]} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
        <span aria-live="polite">Frame {index + 1} of {count} · drag to turn</span>
        {onExit && (
          <button type="button" onClick={onExit} className="font-semibold text-[#007185] hover:text-[#C7511F] hover:underline">
            Back to photos
          </button>
        )}
      </div>
    </div>
  );
}
