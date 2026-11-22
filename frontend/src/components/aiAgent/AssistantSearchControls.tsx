'use client';

export type SearchControl = { key: string; label: string; removeCommand?: string; editCommand?: string };

/** Preserve the displayed listing order in bounded anonymous chat history. */
export function assistantHistoryText(text: string): string {
  if (text.length <= 1000) return text;
  const start = text.lastIndexOf('\n\nListings shown:');
  const interpretation = text.match(/^Interpreted filter changes: \{[^\n]+\}/)?.[0];
  const prefix = interpretation ?? text.slice(0, 280);
  if (start < 0) return text.slice(0, 1000);
  const sources = [...text.slice(start).matchAll(/^(\d+)\. (.+?) — (\/(?:products|services\/listings)\/[1-9]\d*)\s*$/gm)].slice(0, 10);
  if (!sources.length) return text.slice(0, 1000);
  const header = '\n\nListings shown:\n';
  const fixedLength = sources.reduce((sum, row) => sum + `${row[1]}.  — ${row[3]}\n`.length, 0);
  const titleLimit = Math.min(80, Math.floor((1000 - prefix.length - header.length - fixedLength) / sources.length));
  // Never cut a source URL, invent an identity or emit half a JSON proposal.
  if (titleLimit < 1) return prefix.slice(0, 1000);
  return prefix + header + sources.map(row => `${row[1]}. ${row[2].slice(0, titleLimit)} — ${row[3]}`).join('\n');
}

export default function AssistantSearchControls({ controls, disabled, onRefine, onEdit }: {
  controls?: SearchControl[]; disabled?: boolean; onRefine: (command: string) => void; onEdit: (command: string) => void;
}) {
  if (!Array.isArray(controls) || !controls.length) return null;
  return <section aria-label="Active search filters" className="my-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
    <p className="mb-2 text-xs font-bold text-slate-800">Search requirements</p>
    <ul className="flex flex-wrap gap-2">{controls.filter(c => c && typeof c.label === 'string').slice(0, 8).map(control => <li key={control.key} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800">
      <span>{control.label}</span>
      {control.editCommand && <button type="button" disabled={disabled} aria-label={`Edit ${control.label}`} onClick={() => onEdit(control.editCommand!)} className="rounded px-1 font-bold underline disabled:opacity-40">Edit</button>}
      {control.removeCommand && <button type="button" disabled={disabled} aria-label={`Remove ${control.label}`} onClick={() => onRefine(control.removeCommand!)} className="rounded px-1 font-bold disabled:opacity-40">×</button>}
    </li>)}</ul>
    <p className="mt-2 text-[11px] text-slate-600">Vendor location is not delivery coverage. Editing fills the question box; removing a filter runs a new read-only search.</p>
  </section>;
}
