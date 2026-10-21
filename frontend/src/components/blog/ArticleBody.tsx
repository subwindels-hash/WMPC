'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import type { ArticleBlock, InlineSegment } from '@/lib/blog/articleContent';
import { parseInline } from '@/lib/blog/articleContent';

/**
 * Renders the allow-listed article blocks produced by `parseArticleBody`.
 *
 * No `dangerouslySetInnerHTML` anywhere: stored article text can never become
 * executable markup, and links are only rendered when `safeHref` accepted
 * them during parsing.
 */

function Inline({ text }: { text: string }) {
  const segments: InlineSegment[] = parseInline(text);
  return (
    <>
      {segments.map((segment, index) => {
        switch (segment.kind) {
          case 'strong':
            return <strong key={index} className="font-extrabold text-slate-900">{segment.text}</strong>;
          case 'em':
            return <em key={index}>{segment.text}</em>;
          case 'code':
            return <code key={index} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800">{segment.text}</code>;
          case 'link':
            return segment.href?.startsWith('http') ? (
              <a key={index} href={segment.href} className="font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:decoration-primary-700" rel="noopener noreferrer" target="_blank">
                {segment.text}
              </a>
            ) : (
              <Link key={index} href={segment.href ?? '#'} className="font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:decoration-primary-700">
                {segment.text}
              </Link>
            );
          default:
            return <Fragment key={index}>{segment.text}</Fragment>;
        }
      })}
    </>
  );
}

function headingClass(level: 2 | 3 | 4): string {
  if (level === 2) return 'mt-10 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl';
  if (level === 3) return 'mt-8 text-lg font-extrabold text-slate-900';
  return 'mt-6 text-base font-bold text-slate-900';
}

export default function ArticleBody({ blocks }: { blocks: ArticleBlock[] }) {
  return (
    <div className="text-[15px] leading-7 text-slate-700">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case 'heading': {
            const Tag = (`h${block.level}` as 'h2' | 'h3' | 'h4');
            return <Tag key={index} className={headingClass(block.level)}><Inline text={block.text} /></Tag>;
          }
          case 'paragraph':
            return <p key={index} className="mt-4"><Inline text={block.text} /></p>;
          case 'list':
            return block.ordered ? (
              <ol key={index} className="mt-4 list-decimal space-y-2 pl-5 marker:font-bold marker:text-primary-700">
                {block.items.map((item, i) => <li key={i}><Inline text={item} /></li>)}
              </ol>
            ) : (
              <ul key={index} className="mt-4 list-disc space-y-2 pl-5 marker:text-primary-700">
                {block.items.map((item, i) => <li key={i}><Inline text={item} /></li>)}
              </ul>
            );
          case 'quote':
            return (
              <blockquote key={index} className="mt-6 border-l-4 border-primary-600 bg-primary-50/60 px-5 py-4 text-base font-medium italic text-slate-800">
                <Inline text={block.text} />
              </blockquote>
            );
          case 'image':
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={index}
                src={block.src}
                alt={block.alt}
                loading="lazy"
                decoding="async"
                className="mt-6 w-full rounded-2xl border border-slate-200 bg-slate-100 object-cover"
              />
            );
          case 'code':
            return (
              <pre key={index} className="mt-6 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-6 text-slate-100">
                <code>{block.text}</code>
              </pre>
            );
          case 'divider':
            return <hr key={index} className="mt-8 border-slate-200" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
