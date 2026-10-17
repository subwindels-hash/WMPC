'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';

interface Member {
  user_id: number;
  role: string;
}

interface Post {
  id: number;
  author_id: number;
  body: string;
  created_at: string;
  is_pinned?: boolean;
}

export default function CommunityDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const isAuthenticated = useIsAuthenticated();
  const [members, setMembers] = useState<Member[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [body, setBody] = useState('');
  const [joining, setJoining] = useState(false);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    api
      .get(`/communities/${id}/members`)
      .then((response) => setMembers(response.data?.data ?? []))
      .catch(() => setMembers([]));
    api
      .get(`/communities/${id}/posts`)
      .then((response) => setPosts(response.data?.data ?? []))
      .catch(() => setPosts([]));
  }, [id]);

  async function join() {
    setJoining(true);
    try {
      await api.post(`/communities/${id}/join`);
      toast.success('Welcome — you have joined this community.');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not join this community');
    } finally {
      setJoining(false);
    }
  }

  async function createPost(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setPosting(true);
    try {
      const response = await api.post(`/communities/${id}/posts`, { body: body.trim() });
      setPosts((current) => [response.data?.data ?? { id: Date.now(), author_id: 0, body, created_at: new Date().toISOString() }, ...current]);
      setBody('');
      toast.success('Posted to the community');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not publish your post');
    } finally {
      setPosting(false);
    }
  }

  return (
    <PublicFeaturePage
      path="/community-platform"
      eyebrow="Private community"
      title="Community space"
      description="A private space for members to share updates, ask questions and trade safely. Joining may require an active membership."
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">{members.length} member{members.length === 1 ? '' : 's'}</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Owners, moderators and members · moderated to marketplace standards</p>
        </div>
        {!isAuthenticated ? (
          <Link href={`/login?redirect=/communities/${id}`} className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Sign in to join</Link>
        ) : (
          <button type="button" onClick={join} disabled={joining} className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700 disabled:opacity-60">
            {joining ? 'Joining…' : 'Join community'}
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Members</h2>
          <ul className="mt-3 space-y-2">
            {members.length === 0 ? (
              <li className="text-xs text-slate-500">No members have joined yet.</li>
            ) : (
              members.map((member) => (
                <li key={`${member.user_id}-${member.role}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-700">Member #{member.user_id}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-slate-500 ring-1 ring-slate-200">{member.role}</span>
                </li>
              ))
            )}
          </ul>
        </aside>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-extrabold text-slate-900">Discussions</h2>
          {isAuthenticated ? (
            <form onSubmit={createPost} className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="community-post">Share something with the community</label>
              <input
                id="community-post"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Share something with the community…"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
              />
              <button type="submit" disabled={posting || !body.trim()} className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700 disabled:opacity-50">
                {posting ? 'Posting…' : 'Post'}
              </button>
            </form>
          ) : (
            <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
              <Link href={`/login?redirect=/communities/${id}`} className="font-bold text-primary-700 underline">Sign in</Link> to join the discussion.
            </p>
          )}

          <div className="mt-4 space-y-3">
            {posts.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No posts yet — start the conversation.</p>
            ) : (
              posts.map((post) => (
                <article key={post.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-semibold text-slate-500">
                    <span>Member #{post.author_id}</span>
                    <span>{new Date(post.created_at).toLocaleString()}{post.is_pinned ? ' · Pinned' : ''}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">{post.body}</p>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </PublicFeaturePage>
  );
}
