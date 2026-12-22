// COMMUNITY-1, lane C (CMC). PostBody: renders the restricted TipTap document (lib/community/doc-schema.ts) as React, server side, so
// the text is crawlable HTML. An allowlist, like lib/verse/render-content.ts: only the schema's nodes and marks render, anything
// unknown is dropped, all text is escaped by React, links carry rel="ugc nofollow" and open only http(s) or a site path.

import Link from 'next/link';
import { Fragment } from 'react';

import { safeLinkHref } from '@/lib/community/doc-schema';

import { GifFigure } from './gif-figure';
import { QuizEmbed } from './quiz-embed';
import { SpoilerBlock } from './spoiler-block';

import type { CmDoc, GifStored } from '@/lib/community/contract.types';

interface N { type?: string; attrs?: Record<string, unknown>; content?: N[]; text?: string; marks?: Array<{ type: string; attrs?: Record<string, unknown> }> }

function inline(n: N, key: number): React.ReactNode {
  if (n.type === 'hardBreak') return <br key={key} />;
  if (n.type !== 'text' || typeof n.text !== 'string') return null;
  let out: React.ReactNode = n.text;
  for (const m of n.marks ?? []) {
    if (m.type === 'bold') out = <strong>{out}</strong>;
    else if (m.type === 'italic') out = <em>{out}</em>;
    else if (m.type === 'strike') out = <s>{out}</s>;
    else if (m.type === 'link') {
      const href = safeLinkHref(m.attrs?.href);
      if (href) out = href.startsWith('/') ? <Link href={href} rel="ugc nofollow">{out}</Link> : <a href={href} rel="ugc nofollow noopener" target="_blank">{out}</a>;
    }
  }
  return <Fragment key={key}>{out}</Fragment>;
}
const kids = (n: N): React.ReactNode[] => (n.content ?? []).map((c, i) => inline(c, i));

function block(n: N, key: number): React.ReactNode {
  switch (n.type) {
    case 'paragraph': return <p key={key}>{kids(n)}</p>;
    case 'heading': return Number(n.attrs?.level) === 3 ? <h3 key={key}>{kids(n)}</h3> : <h2 key={key}>{kids(n)}</h2>;
    case 'bulletList': return <ul key={key}>{(n.content ?? []).map((c, i) => block(c, i))}</ul>;
    case 'orderedList': return <ol key={key}>{(n.content ?? []).map((c, i) => block(c, i))}</ol>;
    case 'listItem': return <li key={key}>{(n.content ?? []).map((c, i) => (c.type === 'paragraph' ? <Fragment key={i}>{kids(c)}</Fragment> : block(c, i)))}</li>;
    case 'blockquote': return <blockquote key={key}>{(n.content ?? []).map((c, i) => block(c, i))}</blockquote>;
    case 'horizontalRule': return <hr key={key} />;
    case 'spoiler': return <SpoilerBlock key={key}>{(n.content ?? []).map((c, i) => block(c, i))}</SpoilerBlock>;
    case 'quiz': {
      const id = String(n.attrs?.quiz_id ?? '');
      return id ? <QuizEmbed key={key} quizId={id} /> : null;
    }
    case 'gif': {
      const a = n.attrs ?? {};
      const stored = ('removed' in a ? { removed: true, p: a.p, id: a.id } : { p: a.p, id: a.id, w: a.w, h: a.h, alt: a.alt, spoiler: a.spoiler }) as unknown as GifStored;
      return <GifFigure key={key} gif={stored} />;
    }
    default: return null; // poll is rendered by PollBlock; anything else is dropped
  }
}

export function PostBody({ doc }: { doc: CmDoc | null }): React.ReactElement | null {
  if (!doc || !Array.isArray(doc.content)) return null;
  return <div className="cm-prose" data-testid="post-body">{(doc.content as N[]).map((n, i) => block(n, i))}</div>;
}
