'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

export default function CommunityDetailPage() {
  const { id } = useParams() as any;
  const [members, setMembers] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [body, setBody] = useState('');

  useEffect(() => {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/communities/${id}/members`).then(r=>r.json()).then(d=>setMembers(d.data ?? []));
    fetch(`${apiUrl}/api/v1/communities/${id}/posts`).then(r=>r.json()).then(d=>setPosts(d.data ?? []));
  }, [id]);

  const join = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    await fetch(`${apiUrl}/api/v1/communities/${id}/join`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    alert('Joined community — paid gate reuses Membership + Wallet, space reuses Step 173 collaboration + Step 126 chat');
  };

  const createPost = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/communities/${id}/posts`, { method: 'POST', headers: { 'Content-Type':'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ body }) });
    if (res.ok) { setBody(''); const d = await res.json(); setPosts([d.data, ...posts]); }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Community — Product {id} (paid access, private discussions, live chat, roles, moderation, AI moderation)</h1>
      <div className="flex gap-3">
        <button onClick={join} className="bg-black text-white px-4 py-2 rounded text-sm">Join Community</button>
        <div className="text-xs text-gray-500 self-center">{members.length} members • OWNER/ADMIN/MODERATOR/MEMBER hierarchy • AI moderation via AI-SOC Step 127</div>
      </div>
      <div className="grid md:grid-cols-3 gap-6">
        <div className="border rounded p-4">
          <h3 className="font-semibold text-sm">Member Directory — paid gate reuses Membership (Step 9)</h3>
          <div className="mt-3 space-y-2">
            {members.map((m:any)=><div key={m.user_id} className="text-sm flex justify-between"><span>{m.user_id}</span><span className="text-xs bg-gray-100 px-2 py-0.5 rounded">{m.role}</span></div>)}
            {members.length===0 && <div className="text-xs text-gray-500">No members yet</div>}
          </div>
        </div>
        <div className="md:col-span-2 border rounded p-4">
          <h3 className="font-semibold text-sm">Posts — private discussions + live chat (reuses Step 173 collaboration)</h3>
          <div className="mt-3 flex gap-2"><input className="flex-1 border rounded p-2 text-sm" placeholder="Share something..." value={body} onChange={e=>setBody(e.target.value)} /><button onClick={createPost} className="bg-blue-600 text-white px-3 py-2 rounded text-sm">Post</button></div>
          <div className="mt-4 space-y-3">
            {posts.map((p:any)=><div key={p.id} className="bg-gray-50 p-3 rounded text-sm"><div className="font-medium text-xs">{p.author_id} • {new Date(p.created_at).toLocaleString()} {p.is_pinned?'📌':''}</div><div className="mt-1">{p.body}</div></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
