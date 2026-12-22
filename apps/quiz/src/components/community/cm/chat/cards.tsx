'use client';

// COMMUNITY-1 lane B (plan 8.6, S06, S35 state 8): QuizCard (a pasted quiz URL or a shared quiz) and ResultCard (a verified play).
// The message carries only `{ site, quiz_id }` or the score; the title comes from `/api/community/cards/quiz?id=` (cached per tab).

import { withBasePath } from '@/lib/site/base-path';
import { useEffect, useState } from 'react';

import { CHAT } from './copy';

import type { CmEmbed } from '@/lib/community/contract.types';

export interface QuizCardData { id: string; site: string; slug: string; title: string; subject: string | null; questions: number | null; href: string }

const cache = new Map<string, Promise<QuizCardData | null>>();
export function loadQuizCard(id: string, site: string): Promise<QuizCardData | null> {
  const key = `${site}:${id}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(withBasePath(`/api/community/cards/quiz?id=${encodeURIComponent(id)}&site=${encodeURIComponent(site)}`), { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as { card: QuizCardData }).card : null)).catch(() => null);
    cache.set(key, p);
  }
  return p;
}
function useCard(id: string, site: string): QuizCardData | null | undefined {
  const [c, setC] = useState<QuizCardData | null | undefined>(undefined);
  useEffect(() => { let on = true; void loadQuizCard(id, site).then((x) => { if (on) setC(x); }); return () => { on = false; }; }, [id, site]);
  return c;
}
const initials = (s: string): string => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'Q';

export function QuizCard({ embed }: { embed: Extract<CmEmbed, { kind: 'quiz' }> }): React.ReactElement {
  const c = useCard(embed.quiz_id, embed.site);
  if (!c) return <div className="cmc-card cmc-card-sk" aria-hidden={c === undefined}>{c === null ? <span>This quiz is not available.</span> : null}</div>;
  return (
    <div className="cmc-card" data-testid="quiz-card">
      <span className="cmc-card-ini" aria-hidden="true">{initials(c.subject ?? c.title)}</span>
      <div className="cmc-card-t"><b>{c.title}</b><span>{c.subject ? `${c.subject} · ` : ''}{c.questions ? CHAT.quizQuestions(c.questions) : 'Quiz'}</span></div>
      <a className="ux-btn ux-btn-primary ux-btn-sm" href={c.href}>{CHAT.quizPlay}</a>
    </div>
  );
}

export function ResultCard({ embed, handle }: { embed: Extract<CmEmbed, { kind: 'result' }>; handle: string }): React.ReactElement {
  const c = useCard(embed.quiz_id, embed.site);
  const title = c?.title ?? 'a quiz';
  return (
    <div className="cmc-card cmc-res" data-testid="result-card">
      <span className="cmc-res-s" aria-hidden="true">{embed.score}/{embed.total}</span>
      <div className="cmc-card-t"><b>{CHAT.scored(handle, embed.score, embed.total, title)}</b><span className="cmc-verified">{CHAT.verified}</span></div>
      {c ? <a className="ux-btn ux-btn-ghost ux-btn-sm" href={c.href}>{CHAT.beatIt}</a> : null}
    </div>
  );
}
