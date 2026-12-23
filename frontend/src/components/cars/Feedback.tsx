export default function Feedback({ error, notice }: { error: string; notice: string }) {
  return (
    <div aria-live="polite">
      {error && <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-3 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    </div>
  );
}
