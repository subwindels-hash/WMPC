'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

interface Topic {
  id: number;
  title: string;
  body: string;
  view_count: number;
  reply_count: number;
  is_locked: boolean;
  created_at: string;
  author?: { first_name: string; last_name: string };
  category?: { id: number; name: string };
}
interface Post {
  id: number;
  body: string;
  created_at: string;
  author?: { first_name: string; last_name: string };
}

function Thread() {
  const params = useParams();
  const topicId = Number(params.topicId);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const isAuthenticated = useIsAuthenticated();

  async function load() {
    setLoading(true);
    const [t, p] = await Promise.all([
      api.get(`/forum/topics/${topicId}`).catch(() => null),
      api.get(`/forum/topics/${topicId}/posts`).catch(() => null),
    ]);
    if (t?.data?.data) setTopic(t.data.data);
    if (p?.data?.data) setPosts(p.data.data);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId]);

  async function postReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim()) return;
    try {
      const res = await api.post(`/forum/topics/${topicId}/posts`, { body: reply });
      setPosts([...posts, res.data.data]);
      setReply('');
      toast.success('Reply posted');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to reply');
    }
  }

  if (loading) {
    return <div className="h-48 rounded-xl bg-gray-100 animate-pulse" />;
  }
  if (!topic) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500">Topic not found.</p>
        <Link href="/forum" className="text-primary-600 hover:underline text-sm">← Back to forum</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/forum" className="text-sm text-primary-600 hover:underline">← Forum</Link>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">{topic.title}</h1>
        <p className="text-xs text-gray-500">
          {topic.category?.name} · {topic.author ? `${topic.author.first_name} ${topic.author.last_name}` : 'Unknown'} · {formatDate(topic.created_at)} · 👁 {topic.view_count}
        </p>
      </div>

      <Card>
        <p className="whitespace-pre-wrap text-gray-700">{topic.body}</p>
      </Card>

      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">{topic.reply_count} repl{topic.reply_count === 1 ? 'y' : 'ies'}</h2>
        <div className="space-y-3">
          {posts.map((p) => (
            <Card key={p.id}>
              <p className="text-xs text-gray-500 mb-1">
                {p.author ? `${p.author.first_name} ${p.author.last_name}` : 'Unknown'} · {formatDate(p.created_at)}
              </p>
              <p className="whitespace-pre-wrap text-gray-700">{p.body}</p>
            </Card>
          ))}
        </div>
      </div>

      {topic.is_locked ? (
        <p className="text-sm text-gray-500 italic">This topic is locked.</p>
      ) : isAuthenticated ? (
        <Card title="Add a reply">
          <form onSubmit={postReply} className="space-y-3">
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={4}
              placeholder="Write a reply…"
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <Button type="submit">Post reply</Button>
          </form>
        </Card>
      ) : (
        <div className="rounded-xl border border-primary-200 bg-primary-50 p-5 text-sm text-primary-900">
          <strong className="font-extrabold">Join the conversation.</strong>{' '}
          <Link href={`/login?redirect=/forum/${topicId}`} className="font-bold underline">Sign in</Link> or{' '}
          <Link href="/register" className="font-bold underline">create a free account</Link> to reply to this topic.
        </div>
      )}
    </div>
  );
}

export default function ForumThreadPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Thread />
    </main>
  );
}
