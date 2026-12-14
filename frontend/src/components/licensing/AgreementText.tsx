export type Agreement = { locale: 'en'; format: 'TEXT_V1'; text: string; sha256: string };

// Use the server's original plain text both here and at checkout. Do not
// translate, interpret markup, or rebuild the agreement from the latest plan.
export function AgreementText({ agreement, archived = false, title }: {
  agreement: Agreement;
  archived?: boolean;
  title?: string;
}) {
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900" open={!archived}>
      <summary className="cursor-pointer font-semibold">
        {title ?? (archived ? 'Original agreement' : 'Agreement for this purchase')} · English
      </summary>
      <pre lang={agreement.locale} translate="no"
        className="my-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans leading-6 [overflow-wrap:anywhere]">
        {agreement.text}
      </pre>
      <p className="break-all text-xs text-slate-600">Document SHA-256: <code>{agreement.sha256}</code></p>
      <a className="mt-3 inline-block font-semibold text-orange-800 underline"
        download={`windels-agreement-${agreement.sha256.slice(0, 12)}.txt`}
        href={`data:text/plain;charset=utf-8,${encodeURIComponent(agreement.text)}`}>
        Download agreement (.txt)
      </a>
    </details>
  );
}
