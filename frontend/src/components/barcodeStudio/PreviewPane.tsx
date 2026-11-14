'use client';

import { useMemo, useState } from 'react';

/**
 * Live preview + download + print for a generated document.
 * PNG arrives base64; SVG arrives as the raw document text.
 * Printing opens the image in a focused window so the browser print
 * dialog scales it — no hidden iframes left in the page.
 */
export default function PreviewPane({
  format,
  content,
  fileName,
  caption,
  widthPx,
  heightPx,
}: {
  format: 'PNG' | 'SVG' | 'PDF';
  content: string;
  fileName: string;
  caption?: string;
  widthPx?: number;
  heightPx?: number;
}) {
  const [printing, setPrinting] = useState(false);

  const dataUrl = useMemo(() => {
    if (format === 'SVG') {
      const svg = content.startsWith('<svg') ? content : `<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
      return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
    }
    if (format === 'PDF') return `data:application/pdf;base64,${content}`;
    return `data:image/png;base64,${content}`;
  }, [format, content]);

  const download = () => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${fileName}.${format.toLowerCase()}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const print = () => {
    if (format === 'PDF') {
      // The browser's PDF viewer handles print natively.
      window.open(dataUrl, '_blank', 'noopener');
      return;
    }
    setPrinting(true);
    const win = window.open('', '_blank', 'noopener,width=720,height=900');
    if (!win) {
      setPrinting(false);
      alert('Allow pop-ups to print, or download the file and print it.');
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>${fileName}</title></head><body style="margin:24px;display:flex;flex-direction:column;align-items:center;gap:12px"><img src="${dataUrl}" style="max-width:100%;max-height:80vh"/><script>window.onload=()=>{setTimeout(()=>{window.print();window.close();},250)}<\/script></body></html>`,
    );
    win.document.close();
    setTimeout(() => setPrinting(false), 1500);
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-neutral-800">Preview</p>
          {caption ? <p className="text-xs text-neutral-500">{caption}</p> : null}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={download}
            className="rounded-md bg-[#1a4f8b] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#16406f]"
          >
            Download {format}
          </button>
          <button
            type="button"
            onClick={print}
            disabled={printing}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            Print…
          </button>
        </div>
      </div>
      <div className="flex min-h-[180px] items-center justify-center overflow-auto rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-4">
        {format === 'PDF' ? (
          <iframe title="PDF preview" src={dataUrl} className="h-[480px] w-full max-w-[640px] border-0" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt={`${fileName} preview`}
            style={{ maxWidth: '100%', maxHeight: 420, ...(widthPx && heightPx ? { imageRendering: 'pixelated' } : {}) }}
          />
        )}
      </div>
    </div>
  );
}
