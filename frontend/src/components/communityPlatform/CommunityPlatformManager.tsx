'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 168 pure helpers (mirror of backend/src/services/communityPlatform.service.ts)
function reputationScore(posts: number, likes: number, badges: number) {
  const score = posts * 5 + likes * 2 + badges * 20;
  let level = 'NEWBIE';
  if (score >= 1000) level = 'LEADER';
  else if (score >= 500) level = 'EXPERT';
  else if (score >= 100) level = 'CONTRIBUTOR';
  return { score, level };
}
function badgeEarned(criteria: { posts?: number; likes?: number }, stats: { posts: number; likes: number }) {
  if (criteria.posts && stats.posts < criteria.posts) return false;
  if (criteria.likes && stats.likes < criteria.likes) return false;
  return true;
}
function moderationAction(severity: string) {
  switch (severity) {
    case 'low': return 'warn' as const;
    case 'medium': return 'remove' as const;
    case 'high': return 'ban' as const;
    case 'positive': return 'feature' as const;
    default: return 'warn' as const;
  }
}
function eventAttendance(capacity: number, registered: number) {
  return { occupancy: capacity === 0 ? 0 : Math.round((registered / capacity) * 100), isFull: registered >= capacity };
}

export default function CommunityPlatformManager() {
  const [groups, setGroups] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [name, setName] = useState('Nigerian Fashion Vendors');
  const [slug, setSlug] = useState('naija-fashion-vendors');
  const [groupType, setGroupType] = useState('vendor');
  const [isPrivate, setIsPrivate] = useState(false);
  const [eventTitle, setEventTitle] = useState('Q3 Vendor Webinar — AI for Merchants');
  const [eventType, setEventType] = useState('webinar');
  const [capacity, setCapacity] = useState('100');
  const [registered, setRegistered] = useState('85');
  const [posts, setPosts] = useState('42');
  const [likes, setLikes] = useState('180');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* POST-created only */ }, []);

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/community-platform/groups`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, slug, description: 'Private vendor community', type: groupType, isPrivate }),
    });
    if (res.ok) { const d = await res.json(); setGroups([d.data, ...groups]); setMsg(`Community "${name}" created`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(Date.now() + 7 * 86400000).toISOString();
    const res = await fetch(`${API}/api/v1/community-platform/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ title: eventTitle, eventType, startTime: start, isVirtual: true }),
    });
    if (res.ok) { const d = await res.json(); setEvents([d.data, ...events]); setMsg(`Event "${eventTitle}" scheduled`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const rep = reputationScore(parseInt(posts) || 0, parseInt(likes) || 0, 3);
  const badge = badgeEarned({ posts: 20, likes: 100 }, { posts: parseInt(posts) || 0, likes: parseInt(likes) || 0 });
  const att = eventAttendance(parseInt(capacity) || 0, parseInt(registered) || 0);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Communities & Groups — {groups.length}</h3>
          <form onSubmit={createGroup} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={slug} onChange={e => setSlug(e.target.value)} required />
            <select className="border rounded p-2" value={groupType} onChange={e => setGroupType(e.target.value)}>{['general','vendor','customer','product','course','event'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={isPrivate} onChange={e => setIsPrivate(e.target.checked)} />private</label>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {groups.map((g: any) => (
              <div key={g.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{g.name} — {g.type}</span><span className="text-gray-500">{g.is_private ? 'private' : 'public'}</span></div>
            ))}
            {groups.length === 0 && <div className="text-gray-500">CommunityGroup name/slug unique/description/type general|vendor|customer|product/course/event/is_private/created_by. Discussion forums reuse Session 14 forum + Session 7 Q&A — this step extends moderation roles, badges, reputation (no second forum stack).</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Events & Webinars — {events.length}</h3>
          <form onSubmit={createEvent} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={eventTitle} onChange={e => setEventTitle(e.target.value)} required />
            <select className="border rounded p-2" value={eventType} onChange={e => setEventType(e.target.value)}>{['discussion','meetup','webinar','training','launch'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Schedule (+7d, virtual)</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {events.map((ev: any) => (
              <div key={ev.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{ev.title}</span><span className="text-gray-500">{ev.event_type} • {new Date(ev.start_time).toLocaleDateString()} • {ev.is_virtual ? 'virtual' : 'in-person'}</span></div>
            ))}
            {events.length === 0 && <div className="text-gray-500">CommunityEvent group_id/title/event_type discussion|meetup|webinar|training|launch/start_time/end_time/location/is_virtual/created_by. Webinars reuse LiveStream infra Step 20 — no second streaming stack. QaItem question/answer/author/best_answer for Q&A knowledge sharing.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Reputation (reputationScore)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={posts} onChange={e => setPosts(e.target.value)} title="posts" />
            <input className="border rounded p-2 w-16" value={likes} onChange={e => setLikes(e.target.value)} title="likes" />
          </div>
          <div className="text-xs mt-2"><b>{rep.score} pts — {rep.level}</b></div>
          <div className="text-xs text-gray-500 mt-1">ReputationScore user_id unique/score/level; Badge name/criteria JSON; UserBadge user_id/badge_id/awarded_at.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Badges (badgeEarned)</h4>
          <div className="text-xs mt-2"><b>{badge ? '✓ Badge earned: Community Champion' : '✗ Need 20 posts + 100 likes'}</b></div>
          <div className="text-xs text-gray-500 mt-1">criteria posts/likes checked against user stats — auto-awarded, displayed on vendor/customer profiles.</div>
        </div>
        <div className="border rounded p-4 bg-red-50 dark:bg-red-900/10">
          <h4 className="font-semibold text-sm">Moderation (moderationAction)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>high → <b>ban</b> • medium → <b>remove</b> • low → <b>warn</b> • positive → <b>feature</b></div>
            <div className="text-gray-500">CommunityModeration user_id/group_id/action warn|remove|ban|feature/reason/mod_by; AiCommunityAssistant answers from Knowledge Graph Step 159 + forum history.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Event Attendance</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={registered} onChange={e => setRegistered(e.target.value)} title="registered" />
            <span>/</span><input className="border rounded p-2 w-16" value={capacity} onChange={e => setCapacity(e.target.value)} title="capacity" />
          </div>
          <div className="mt-2 h-2 bg-gray-200 rounded overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${att.occupancy}%` }} /></div>
          <div className="text-xs mt-1"><b>{att.occupancy}%</b> — {att.isFull ? 'FULL — waitlist on' : 'seats open'} (eventAttendance)</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
