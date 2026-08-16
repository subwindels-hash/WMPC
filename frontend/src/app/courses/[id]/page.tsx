'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

export default function CourseDetailPage() {
  const { id } = useParams() as any;
  const [chapters, setChapters] = useState<any[]>([]);
  const [enrollment, setEnrollment] = useState<any>(null);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/courses/${id}/chapters`).then(r => r.json()).then(d => setChapters(d.data ?? []));
    if (token) {
      fetch(`${apiUrl}/api/v1/courses/${id}/enrollment`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setEnrollment(d.data ?? null)).catch(()=>{});
    }
  }, [id]);

  const enroll = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/courses/${id}/enroll`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    setEnrollment(data.data);
    alert('Enrolled — certificate reuses Step 167, AI tutor reuses Step 181 AI Agent OS');
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Hosted Course — {id}</h1>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Chapters & Lessons — video/audio, duration, quiz, assignment, locking</h3>
        <div className="mt-3 space-y-4">
          {chapters.length === 0 ? <div className="text-sm text-gray-500">No chapters yet — vendor creates via CourseChapter/CourseLesson API (deep engine)</div> : chapters.map((c: any) => (
            <div key={c.id} className="border rounded p-3">
              <div className="font-medium">{c.title} <span className="text-xs text-gray-500">pos {c.position}</span></div>
              <div className="ml-4 mt-2 space-y-1">
                {(c.lessons ?? []).map((l: any) => (
                  <div key={l.id} className="text-sm flex justify-between items-center bg-gray-50 p-2 rounded">
                    <div>{l.is_locked ? '🔒' : '▶️'} {l.title} — {l.duration_min} min {l.quiz ? '🧠 quiz' : ''} {l.assignment ? '📝 assignment' : ''}</div>
                    <div className="text-xs text-gray-500">{l.video_url ? 'video' : l.audio_url ? 'audio' : 'text'}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold">Enrollment & Progress — progress tracking + certificate (Step 167 reuse) + AI tutor (Step 181)</h4>
        {enrollment ? (
          <div className="text-sm mt-2">Progress: {enrollment.progress_pct}% • Completed lessons: {enrollment.completed_lessons} • {enrollment.is_completed ? `✅ Completed — Certificate: ${enrollment.certificate_url}` : 'In progress'}</div>
        ) : (
          <button onClick={enroll} className="mt-3 bg-black text-white px-4 py-2 rounded text-sm">Enroll Now</button>
        )}
      </div>
    </div>
  );
}
