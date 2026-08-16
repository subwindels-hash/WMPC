'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 167 pure helpers (mirror of backend/src/services/learningPlatform.service.ts)
function learningProgressPct(completed: number, total: number) {
  return total === 0 ? 0 : Math.round((completed / total) * 100);
}
function assessmentScore(correct: number, total: number) {
  const score = total === 0 ? 0 : Math.round((correct / total) * 100);
  return { score, passed: score >= 70 };
}
function ceCredits(completedCourses: number, hoursPerCourse = 2) {
  return completedCourses * hoursPerCourse;
}
function certificationEligibility(progressPct: number, assessmentPassed: boolean) {
  return progressPct >= 80 && assessmentPassed;
}

export default function LearningPlatformManager() {
  const [paths, setPaths] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [pathName, setPathName] = useState('Vendor Onboarding — Digital Commerce');
  const [pathHours, setPathHours] = useState('12');
  const [programId, setProgramId] = useState('1');
  const [assessmentTitle, setAssessmentTitle] = useState('Mid-course assessment');
  const [completed, setCompleted] = useState('6');
  const [total, setTotal] = useState('8');
  const [correct, setCorrect] = useState('7');
  const [qTotal, setQTotal] = useState('10');
  const [coursesDone, setCoursesDone] = useState('4');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* POST-created only */ }, []);

  const createPath = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/learning/paths`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name: pathName, description: 'Structured learning path', courses: [], durationHours: parseInt(pathHours) || 0 }),
    });
    if (res.ok) { const d = await res.json(); setPaths([d.data, ...paths]); setMsg(`Learning path created — ${d.data.name}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/learning/assessments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({
        programId: parseInt(programId), title: assessmentTitle,
        questions: [
          { q: 'What does escrow protect?', options: ['Buyer', 'Seller', 'Both'], answer: 'Both', points: 10 },
          { q: 'How many days before auto-release?', options: ['1', '7', '30'], answer: '7', points: 10 },
        ],
        passingScore: 70, durationMin: 30,
      }),
    });
    if (res.ok) { const d = await res.json(); setAssessments([d.data, ...assessments]); setMsg(`Assessment created — ${d.data.title}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const prog = learningProgressPct(parseInt(completed) || 0, parseInt(total) || 0);
  const asc = assessmentScore(parseInt(correct) || 0, parseInt(qTotal) || 0);
  const ce = ceCredits(parseInt(coursesDone) || 0);
  const eligible = certificationEligibility(prog, asc.passed);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Learning Paths & Certification Programs — {paths.length}</h3>
          <form onSubmit={createPath} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={pathName} onChange={e => setPathName(e.target.value)} required />
            <input className="border rounded p-2 w-20" value={pathHours} onChange={e => setPathHours(e.target.value)} title="duration hours" />
            <button className="bg-black text-white px-3 rounded">Create Path</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {paths.map((p: any) => (
              <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.name}</span><span className="text-gray-500">{p.duration_hours}h • {p.is_active ? 'active' : 'inactive'}</span></div>
            ))}
            {paths.length === 0 && <div className="text-gray-500">LearningPath name/description/courses JSON program_id+order/duration_hours/is_active. CertificationProgram name/modules/passing_score 70/is_active + Certificate program_id/user_id/certificate_code/score/issued_at/expires_at — reuses Step 167 certification logic (single certificate system).</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Assessments — {assessments.length}</h3>
          <form onSubmit={createAssessment} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={programId} onChange={e => setProgramId(e.target.value)} title="program id" required />
            <input className="border rounded p-2 flex-1" value={assessmentTitle} onChange={e => setAssessmentTitle(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create Assessment</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {assessments.map((a: any) => (
              <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.title} (program {a.program_id})</span><span className="text-gray-500">pass {a.passing_score}% • {a.duration_min}min</span></div>
            ))}
            {assessments.length === 0 && <div className="text-gray-500">Assessment program_id/title/questions JSON q+options+answer+points/passing_score 70/duration_min. submitAssessment auto-scores (assessmentScore) and records AssessmentResult; DigitalCertificate issued on eligibility.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Progress (learningProgressPct)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={completed} onChange={e => setCompleted(e.target.value)} />
            <span>/</span><input className="border rounded p-2 w-16" value={total} onChange={e => setTotal(e.target.value)} />
          </div>
          <div className="mt-2 h-2 bg-gray-200 rounded overflow-hidden"><div className="h-full bg-indigo-500" style={{ width: `${prog}%` }} /></div>
          <div className="text-xs mt-1"><b>{prog}%</b> — LearningProgress program_id/user_id/lesson/status; VendorAcademy/CustomerLearningCenter/StaffTraining are scoped catalogs over the same engine.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Assessment (assessmentScore)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={correct} onChange={e => setCorrect(e.target.value)} />
            <span>/</span><input className="border rounded p-2 w-16" value={qTotal} onChange={e => setQTotal(e.target.value)} />
          </div>
          <div className="text-xs mt-2"><b>{asc.score}%</b> — <span className={asc.passed ? 'text-green-600' : 'text-red-600'}>{asc.passed ? 'passed' : 'failed'}</span> (≥70)</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">CE Credits (ceCredits)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={coursesDone} onChange={e => setCoursesDone(e.target.value)} /> <span>courses × 2h</span>
          </div>
          <div className="text-xs mt-2"><b>{ce} CE credits</b> — CeCredit user_id/program_id/credits/hours/expires_at.</div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h4 className="font-semibold text-sm">Certification Eligibility</h4>
          <div className="text-xs mt-2"><b>{eligible ? '✓ ELIGIBLE' : '✗ NOT ELIGIBLE'}</b> — needs ≥80% progress + passed assessment. AiLearningAssistant (AI tutor) reuses AI Copilot Step 137 + Agent OS intent; LearningAnalytics period/enrollments/completion_rate/avg_score.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
