"use client";

import { useState } from "react";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setDone(true);
  }

  if (done) {
    return (
      <div className="mx-auto mt-6 flex max-w-md items-center justify-center gap-2 rounded-full border border-pine/30 bg-pine/10 px-6 py-4 text-sm font-semibold text-pine">
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
            clipRule="evenodd"
          />
        </svg>
        You&apos;re in! First pick drops in your inbox next week.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-6 max-w-md" noValidate>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="newsletter-email">
          Email address
        </label>
        <input
          id="newsletter-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-13 flex-1 rounded-full border border-stone-900/15 bg-white px-5 text-sm outline-none transition placeholder:text-ink-soft/60 focus:border-flame focus:ring-2 focus:ring-flame/30"
        />
        <button
          type="submit"
          className="h-13 rounded-full bg-flame px-7 text-sm font-semibold text-white transition hover:bg-flame-deep"
        >
          Subscribe
        </button>
      </div>
      {error && <p className="mt-2 text-center text-xs font-medium text-flame">{error}</p>}
    </form>
  );
}
