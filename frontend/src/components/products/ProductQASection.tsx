'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import Button from '@/components/ui/Button';
import toast from 'react-hot-toast';

interface AnswerItem {
  id: number;
  answer: string;
  isVendor: boolean;
  isVerifiedVendor: boolean;
  authorName: string;
  createdAt: string;
}

interface QuestionItem {
  id: number;
  question: string;
  isAnswered: boolean;
  authorName: string;
  createdAt: string;
  answers: AnswerItem[];
}

export default function ProductQASection({
  productId,
  vendorId,
}: {
  productId: number;
  vendorId: number;
}) {
  const isAuthenticated = useIsAuthenticated();
  const [items, setItems] = useState<QuestionItem[]>([]);
  const [search, setSearch] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const [replyingId, setReplyingId] = useState<number | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  const loadQuestions = useCallback(async (query?: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/products/${productId}/questions`, {
        params: query?.trim() ? { search: query.trim() } : undefined,
      });
      setItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (questionText.trim().length < 5) {
      toast.error('Please enter at least 5 characters for your question');
      return;
    }
    setAsking(true);
    try {
      await api.post(`/products/${productId}/questions`, { question: questionText.trim() });
      setQuestionText('');
      toast.success('Question posted! The seller has been notified.');
      await loadQuestions(search);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not post question');
    } finally {
      setAsking(false);
    }
  }

  async function handleAnswer(questionId: number) {
    if (answerDraft.trim().length < 2) return;
    setSubmittingAnswer(true);
    try {
      await api.post(`/products/${productId}/questions/${questionId}/answers`, {
        answer: answerDraft.trim(),
      });
      setAnswerDraft('');
      setReplyingId(null);
      toast.success('Answer published');
      await loadQuestions(search);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error?.message ||
          'Only the seller, platform staff, or verified buyers can answer questions',
      );
    } finally {
      setSubmittingAnswer(false);
    }
  }

  return (
    <section
      id="product-qa"
      aria-label="Customer questions and seller answers"
      className="mt-10 rounded-xl border border-[#D5D9D9] bg-white p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F1111]">Customer Questions &amp; Seller Answers</h2>
          <p className="text-xs text-slate-600">
            Ask pre-purchase questions about sizing, compatibility, warranty, or shipping — answered publicly by the seller and verified buyers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadQuestions(search);
            }}
            placeholder="Search existing Q&A…"
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
          />
          <Button variant="secondary" onClick={() => void loadQuestions(search)}>
            Search
          </Button>
        </div>
      </div>

      {/* Ask the Seller Form */}
      {isAuthenticated ? (
        <form onSubmit={handleAsk} className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 sm:flex-row">
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Have a question for the seller? Type it here…"
            maxLength={500}
            className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          />
          <Button type="submit" disabled={asking}>
            {asking ? 'Posting…' : 'Ask the Seller'}
          </Button>
        </form>
      ) : (
        <p className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-700">
          <Link href={`/login?redirect=/products/${productId}#product-qa`} className="font-bold text-primary-700 hover:underline">
            Sign in
          </Link>{' '}
          to ask the seller a question about this listing (Seller #{vendorId}).
        </p>
      )}

      {/* Q&A List */}
      {loading ? (
        <p className="text-sm text-gray-500">Loading questions…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">
          No questions asked yet — be the first to ask the seller about this item!
        </p>
      ) : (
        <div className="divide-y divide-gray-100">
          {items.map((q) => (
            <div key={q.id} className="py-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-bold text-gray-900">
                  <span className="mr-1.5 text-orange-700">Q:</span>
                  {q.question}
                </p>
                <span className="text-[11px] text-gray-400">
                  Asked by {q.authorName} · {new Date(q.createdAt).toLocaleDateString()}
                </span>
              </div>

              {q.answers.length > 0 ? (
                <div className="space-y-2 pl-4 border-l-2 border-emerald-200">
                  {q.answers.map((a) => (
                    <div key={a.id} className="text-sm text-gray-700">
                      <p>
                        <span className="mr-1.5 font-bold text-emerald-800">A:</span>
                        {a.answer}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                        <span className="font-medium text-gray-700">{a.authorName}</span>
                        {a.isVendor && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            {a.isVerifiedVendor ? '✓ Verified Seller' : 'Seller'}
                          </span>
                        )}
                        <span>· {new Date(a.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="pl-4 text-xs italic text-gray-400">Awaiting seller response</p>
              )}

              {isAuthenticated && (
                <div className="pl-4">
                  {replyingId === q.id ? (
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                        placeholder="Write a helpful answer (seller or verified buyer)…"
                        maxLength={1000}
                        className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-1.5">
                        <Button
                          onClick={() => void handleAnswer(q.id)}
                          disabled={submittingAnswer}
                        >
                          {submittingAnswer ? 'Saving…' : 'Post Answer'}
                        </Button>
                        <Button variant="secondary" onClick={() => setReplyingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(q.id);
                        setAnswerDraft('');
                      }}
                      className="text-xs font-semibold text-[#007185] hover:underline"
                    >
                      Answer this question
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
