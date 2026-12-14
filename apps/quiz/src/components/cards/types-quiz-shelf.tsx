'use client';
// KpopCards CARDS-UPGRADE-1, lane E (NET_CARDS_NEW_TYPES): the quiz shelf. One locked card with its question and a field for the answer; a right answer adds the card to the
// player's binder (no pack, no shards), a wrong one counts a try (3 a day on each card). It reads GET /api/cards/types/quiz and sends POST /api/cards/types/quiz. The answer is
// checked in the database: this component never holds one. With the flag off the route answers 404 and the shelf renders nothing. Mounted by a screen of another lane
// (request to ORCH in docs/o1/requests/CARDS.md); until then it is not on any page.
import { useCallback, useEffect, useId, useState } from 'react';

import { NEW_TYPES_ROUTES } from '@/lib/kpopcards/new-types-data';
import { newKey } from '@/lib/kpopcards/registry';
import { withBasePath } from '@/lib/site/base-path';

import { TypesFace } from './types-face';

import type { QuizAnswerResponse, QuizCardView } from '@/lib/kpopcards/new-types';
import type { SlimCard } from '@/lib/cards/ui-types';

type Msg = { tone: 'ok' | 'no' | 'err'; text: string };

/** The card as the face reads it. A quiz card has no photo and sits on a group's pocket. */
export function quizSlim(q: Pick<QuizCardView, 'n' | 'entity' | 'name'>): SlimCard {
  return { n: q.n, num: `BV1-${String(q.n).padStart(4, '0')}`, entity: q.entity, kind: 'group', rarity: 'U', edition: 'stage', name: q.name, group: q.name, debutYear: null, img: null, fx: 50, fy: 30, sub: null, variant: 'quiz' };
}

function QuizItem({ q, onChange }: { q: QuizCardView; onChange: (n: number, patch: Partial<QuizCardView>) => void }): React.ReactElement {
  const id = useId();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (busy || answer.trim() === '') return;
    setBusy(true);
    setMsg(null);
    try {
      const key = newKey();
      const res = await fetch(withBasePath(NEW_TYPES_ROUTES.quiz), { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify({ card: q.n, answer, key }) });
      const j = (await res.json().catch(() => null)) as (QuizAnswerResponse & { error?: string }) | null;
      if (!res.ok || !j || j.error) { setMsg({ tone: 'err', text: 'Something went wrong. Try again in a moment.' }); return; }
      if (j.owned) {
        onChange(q.n, { unlocked: true, triesLeft: j.triesLeft, ...(j.text ? { text: j.text } : {}), ...(j.source ? { source: j.source } : {}) });
        setMsg({ tone: 'ok', text: 'Unlocked. The card is in your binder.' });
      } else {
        onChange(q.n, { triesLeft: j.triesLeft });
        setMsg({ tone: 'no', text: j.triesLeft > 0 ? `Not this one. ${j.triesLeft} ${j.triesLeft === 1 ? 'try' : 'tries'} left today.` : 'No tries left on this card today. Come back tomorrow.' });
      }
    } catch {
      setMsg({ tone: 'err', text: 'Something went wrong. Try again in a moment.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="kcu-q">
      <div className="kcu-q-card"><TypesFace card={quizSlim(q)} className="" missing={!q.unlocked} /></div>
      {q.unlocked ? (
        <p className="kcu-q-msg kcu-q-src">{q.text}{q.source ? <> <a href={q.source.url} rel="noopener noreferrer" target="_blank">Source: {q.source.label}</a></> : null}</p>
      ) : (
        <form onSubmit={(e) => { void submit(e); }}>
          <label htmlFor={`${id}-a`}>{q.question}</label>
          <input id={`${id}-a`} name="answer" type="text" autoComplete="off" maxLength={120} value={answer} onChange={(e) => setAnswer(e.target.value)} disabled={q.triesLeft <= 0} />
          <button type="submit" disabled={busy || q.triesLeft <= 0 || answer.trim() === ''}>Unlock this card</button>
          <p className="kcu-q-msg" role="status" aria-live="polite">{msg ? msg.text : q.triesLeft <= 0 ? 'No tries left on this card today. Come back tomorrow.' : ''}</p>
        </form>
      )}
    </li>
  );
}

/** The shelf. `initial` is for tests and the proofs: with it nothing is fetched. */
export function TypesQuizShelf({ initial }: { initial?: QuizCardView[] }): React.ReactElement | null {
  const [cards, setCards] = useState<QuizCardView[] | null>(initial ?? null);
  useEffect(() => {
    if (initial) return;
    let live = true;
    void (async () => {
      try {
        const res = await fetch(withBasePath(NEW_TYPES_ROUTES.quiz), { cache: 'no-store', credentials: 'same-origin' });
        const j = res.ok ? ((await res.json().catch(() => null)) as { cards?: QuizCardView[] } | null) : null;
        if (live) setCards(Array.isArray(j?.cards) ? j.cards : []);
      } catch {
        if (live) setCards([]);
      }
    })();
    return () => { live = false; };
  }, [initial]);
  const change = useCallback((n: number, patch: Partial<QuizCardView>) => setCards((cs) => (cs ?? []).map((c) => (c.n === n ? { ...c, ...patch } : c))), []);
  if (!cards || cards.length === 0) return null;
  return (
    <section className="kcu-types-ui" aria-labelledby="kcu-quiz-h">
      <h2 id="kcu-quiz-h">Quiz cards</h2>
      <p>Answer one question about a group to unlock its card. These cards never come in packs.</p>
      <ul className="kcu-q-grid" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {cards.map((q) => <QuizItem key={q.n} q={q} onChange={change} />)}
      </ul>
    </section>
  );
}
