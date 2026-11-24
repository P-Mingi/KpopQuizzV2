'use client';

// COMMUNITY-1, lane C (CMC). The text of a comment (plan 8.3, 8.5): mentions from the stored entities (a link to the passport), inline
// `||spoilers||`, plain links never made clickable here (links in comments are checked by the filters, shown as text). React escapes
// everything; nothing is injected as HTML.

import Link from 'next/link';

import { splitInlineSpoilers } from '@/lib/community/spoilers';

import { InlineSpoiler } from './spoiler-block';

import type { CmEntities } from '@/lib/community/contract.types';

export function RichText({ body, entities }: { body: string; entities: CmEntities | null }): React.ReactElement {
  const mentions = [...(entities?.mentions ?? [])].sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let at = 0;
  const pushText = (t: string, key: string): void => {
    for (const [i, s] of splitInlineSpoilers(t).entries()) {
      parts.push(s.spoiler ? <InlineSpoiler key={`${key}-${i}`}>{s.text}</InlineSpoiler> : <span key={`${key}-${i}`}>{s.text}</span>);
    }
  };
  for (const m of mentions) {
    if (m.start < at || m.end > body.length) continue;
    if (m.start > at) pushText(body.slice(at, m.start), `t${at}`);
    parts.push(<Link key={`m${m.start}`} href={`/u/${encodeURIComponent(m.handle)}`}>{body.slice(m.start, m.end)}</Link>);
    at = m.end;
  }
  if (at < body.length) pushText(body.slice(at), `t${at}`);
  return <>{parts}</>;
}
