'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';

interface Lesson {
  id: number;
  title: string;
  duration_min?: number;
  is_locked?: boolean;
  quiz?: boolean;
  assignment?: boolean;
  video_url?: string | null;
  audio_url?: string | null;
}

interface Chapter {
  id: number;
  title: string;
  position: number;
  lessons?: Lesson[];
}

interface Enrollment {
  progress_pct: number;
  completed_lessons: number;
  is_completed: boolean;
  certificate_url?: string | null;
}

export default function CourseDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const isAuthenticated = useIsAuthenticated();
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    api
      .get(`/courses/${id}/chapters`)
      .then((response) => setChapters(response.data?.data ?? []))
      .catch(() => setChapters([]))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!isAuthenticated) {
      setEnrollment(null);
      return;
    }
    api
      .get(`/courses/${id}/enrollment`)
      .then((response) => setEnrollment(response.data?.data ?? null))
      .catch(() => setEnrollment(null));
  }, [id, isAuthenticated]);

  async function enroll() {
    setEnrolling(true);
    try {
      const response = await api.post(`/courses/${id}/enroll`);
      setEnrollment(response.data?.data ?? null);
      toast.success('You are enrolled — your progress and certificate will appear here.');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not enroll in this course');
    } finally {
      setEnrolling(false);
    }
  }

  const lessonCount = chapters.reduce((total, chapter) => total + (chapter.lessons?.length ?? 0), 0);

  return (
    <PublicFeaturePage
      path="/learning"
      eyebrow="Online course"
      title="Course programme"
      description="Structured video and audio lessons with quizzes, assignments and a verifiable certificate on completion."
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Curriculum</h2>
          <p className="mt-1 text-xs text-slate-500">{chapters.length} chapters · {lessonCount} lessons</p>
          <div className="mt-4 space-y-4">
            {loading ? (
              <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ) : chapters.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                The curriculum for this course is being finalised. Check back soon or browse other courses.
              </p>
            ) : (
              chapters.map((chapter, index) => (
                <article key={chapter.id} className="rounded-xl border border-slate-200">
                  <header className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                      {index + 1}. {chapter.title}
                    </h3>
                    <span className="text-[10px] text-slate-500">{(chapter.lessons ?? []).length} lessons</span>
                  </header>
                  <ul className="divide-y divide-slate-100">
                    {(chapter.lessons ?? []).map((lesson) => (
                      <li key={lesson.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                        <span className="text-slate-700">
                          {lesson.is_locked ? '🔒' : '▶️'} {lesson.title}
                          {lesson.duration_min ? <span className="ml-2 text-[10px] text-slate-400">{lesson.duration_min} min</span> : null}
                        </span>
                        <span className="flex shrink-0 gap-1.5">
                          {lesson.quiz && <span className="rounded bg-[#E5E7EB] px-1.5 py-0.5 text-[9px] font-bold text-slate-700 ring-1 ring-slate-300">Quiz</span>}
                          {lesson.assignment && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">Assignment</span>}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                            {lesson.video_url ? 'Video' : lesson.audio_url ? 'Audio' : 'Reading'}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Your enrolment</h2>
            {!isAuthenticated ? (
              <div className="mt-3">
                <p className="text-xs leading-5 text-slate-600">Sign in to enroll, track lessons and claim your certificate.</p>
                <Link href={`/login?redirect=/courses/${id}`} className="mt-3 block rounded-lg bg-primary-700 px-4 py-2 text-center text-xs font-bold text-white hover:bg-primary-700">Sign in to enroll</Link>
                <Link href="/register" className="mt-2 block rounded-lg border border-slate-300 px-4 py-2 text-center text-xs font-bold text-slate-800 hover:bg-slate-50">Create free account</Link>
              </div>
            ) : enrollment ? (
              <div className="mt-3 space-y-3 text-xs text-slate-600">
                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span>Progress</span><span>{enrollment.progress_pct}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-primary-600" style={{ width: `${Math.min(100, Math.max(0, enrollment.progress_pct))}%` }} />
                  </div>
                </div>
                <p>{enrollment.completed_lessons} lessons completed</p>
                {enrollment.is_completed ? (
                  <p className="rounded-lg bg-emerald-50 p-3 text-emerald-800">
                    ✓ Course completed{enrollment.certificate_url ? <> — <a href={enrollment.certificate_url} className="font-bold underline" target="_blank" rel="noreferrer">view certificate</a></> : null}
                  </p>
                ) : (
                  <p className="rounded-lg bg-slate-50 p-3">Continue from your last lesson in the curriculum.</p>
                )}
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-xs leading-5 text-slate-600">Enroll once to unlock every lesson, quiz and certificate for this course.</p>
                <button type="button" onClick={enroll} disabled={enrolling} className="mt-3 w-full rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-60">
                  {enrolling ? 'Enrolling…' : 'Enroll now'}
                </button>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-xs leading-5 text-slate-600 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">What&apos;s included</h2>
            <ul className="mt-2 space-y-1.5">
              <li>• Lifetime access to the lessons in this course</li>
              <li>• Quizzes and assignments with feedback</li>
              <li>• Verifiable certificate on completion</li>
              <li>• Learning support from the course provider</li>
            </ul>
            <Link href="/learning" className="mt-4 inline-block font-bold text-primary-700 hover:underline">Browse all courses →</Link>
          </section>
        </aside>
      </div>
    </PublicFeaturePage>
  );
}
