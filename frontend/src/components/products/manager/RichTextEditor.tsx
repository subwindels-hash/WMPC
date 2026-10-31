'use client';
import { useRef, useState } from 'react';

/**
 * Rich product description editor. Output HTML is ALWAYS re-sanitized on the
 * server (backend/src/utils/productHtml.ts) before storage; this editor only
 * produces allow-listed markup. Includes a live customer-facing preview.
 */
export default function RichTextEditor({ value, onChange, label = 'Full description' }: {
  value: string; onChange: (html: string) => void; label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState(false);
  const [lastValue, setLastValue] = useState(value);

  // Keep the editable surface in sync when the value changes externally
  // (draft restore / AI apply) without clobbering the caret while typing.
  if (value !== lastValue) {
    setLastValue(value);
    if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value;
  }

  function exec(command: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    if (ref.current) onChange(ref.current.innerHTML);
  }
  function wrapBlock(tag: string) { exec('formatBlock', tag); }
  function insertLink() {
    const url = window.prompt('Link URL (https://…)');
    if (url && /^https?:\/\//.test(url)) exec('createLink', url);
  }
  function insertTable() {
    exec('insertHTML', '<table><thead><tr><th>Feature</th><th>Detail</th></tr></thead><tbody><tr><td></td><td></td></tr></tbody></table><p></p>');
  }
  function insertCollapsible() {
    exec('insertHTML', '<details><summary>More details</summary><p></p></details><p></p>');
  }
  function insertHighlights() {
    exec('insertHTML', '<h3>Highlights</h3><ul><li><strong></strong></li><li></li></ul><p></p>');
  }

  const btn = 'rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-[#c54300] hover:text-[#c54300]';
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold">{label}</span>
        <button type="button" className={btn} onClick={() => setPreview((p) => !p)}>{preview ? '✏️ Keep editing' : '👁 Customer preview'}</button>
      </div>
      {preview ? (
        <div className="prose prose-sm max-w-none rounded-lg border border-slate-200 bg-white p-4 [&_table]:w-full [&_td]:border [&_td]:p-1 [&_th]:border [&_th]:p-1"
          dangerouslySetInnerHTML={{ __html: value || '<p><em>Nothing to preview yet.</em></p>' }} />
      ) : (
        <>
          <div className="flex flex-wrap gap-1 rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 p-1.5" role="toolbar" aria-label="Formatting">
            <button type="button" className={btn} onClick={() => wrapBlock('h2')}>H2</button>
            <button type="button" className={btn} onClick={() => wrapBlock('h3')}>H3</button>
            <button type="button" className={btn} onClick={() => wrapBlock('p')}>¶</button>
            <button type="button" className={btn} onClick={() => exec('bold')}><strong>B</strong></button>
            <button type="button" className={btn} onClick={() => exec('italic')}><em>I</em></button>
            <button type="button" className={btn} onClick={() => exec('insertUnorderedList')}>• List</button>
            <button type="button" className={btn} onClick={() => exec('insertOrderedList')}>1. List</button>
            <button type="button" className={btn} onClick={insertTable}>Table</button>
            <button type="button" className={btn} onClick={insertHighlights}>Highlights</button>
            <button type="button" className={btn} onClick={insertCollapsible}>Collapsible</button>
            <button type="button" className={btn} onClick={insertLink}>Link</button>
            <button type="button" className={btn} onClick={() => exec('removeFormat')}>Clear format</button>
          </div>
          <div
            ref={ref}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={label}
            className="prose prose-sm max-w-none min-h-44 rounded-b-lg border border-slate-200 bg-white p-3 text-sm outline-none focus:border-[#c54300] [&_table]:w-full [&_td]:border [&_td]:p-1 [&_th]:border [&_th]:p-1"
            onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
            dangerouslySetInnerHTML={{ __html: value }}
          />
          <p className="mt-1 text-[11px] text-slate-500">Saved HTML is sanitized on the server. Scripts and unsafe markup are stripped automatically.</p>
        </>
      )}
    </div>
  );
}
