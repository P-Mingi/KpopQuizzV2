'use client';

// COMMUNITY-1 lane B (plan 8.1): the tokenizer's tree as React elements. Never raw HTML: every string is a text node.
// Links carry rel="ugc nofollow noopener". A spoiler is a button that uncovers its text (CLS-free: it keeps its box).

import { useState } from 'react';

import { tokenize } from '@/lib/community/chat-format';

import type { Inline } from '@/lib/community/chat-format';
import type { CmEntities } from '@/lib/community/contract.types';

function Spoiler({ children }: { children: React.ReactNode }): React.ReactElement {
  const [on, setOn] = useState(false);
  return (
    <button type="button" className={`cmc-spoiler${on ? ' is-shown' : ''}`} aria-label={on ? 'Spoiler, shown. Tap to hide' : 'Spoiler, hidden. Tap to reveal'} aria-pressed={on} onClick={() => setOn(!on)}>
      <span aria-hidden={!on}>{children}</span>
    </button>
  );
}

function render(c: readonly Inline[], key: string): React.ReactNode[] {
  return c.map((x, i) => {
    const k = `${key}.${i}`;
    switch (x.t) {
      case 'text': return <span key={k}>{x.s}</span>;
      case 'bold': return <strong key={k}>{render(x.c, k)}</strong>;
      case 'italic': return <em key={k}>{render(x.c, k)}</em>;
      case 'strike': return <s key={k}>{render(x.c, k)}</s>;
      case 'spoiler': return <Spoiler key={k}>{render(x.c, k)}</Spoiler>;
      case 'mention': return <span key={k} className="cmc-mention" data-user={x.user_id}>@{x.handle}</span>;
      case 'link': return <a key={k} href={x.url} className="cmc-link" target="_blank" rel="ugc nofollow noopener">{x.label}</a>;
    }
  });
}

export function MessageBody({ body, entities }: { body: string; entities: CmEntities | null }): React.ReactElement {
  const blocks = tokenize(body, entities);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; ) {
    const b = blocks[i]!;
    if (b.quote) {
      const group: React.ReactNode[] = [];
      let j = i;
      while (j < blocks.length && blocks[j]!.quote) { group.push(<span key={j} className="cmc-ql">{render(blocks[j]!.c, `q${j}`)}</span>); j++; }
      out.push(<blockquote key={`g${i}`} className="cmc-quote">{group}</blockquote>);
      i = j;
    } else {
      out.push(<span key={i} className="cmc-line">{render(b.c, `l${i}`)}</span>);
      i++;
    }
  }
  return <div className="cmc-body">{out}</div>;
}
