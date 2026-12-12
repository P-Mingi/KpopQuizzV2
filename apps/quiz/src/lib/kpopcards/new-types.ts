// KpopCards CARDS-UPGRADE-1, lane E: the four new card types (birthday edition, debut anniversary, quiz card, fact card), behind NET_CARDS_NEW_TYPES.
// This file is lane E's own contract: the shapes and paths of its two routes (app/api/cards/types/quiz), the pure helpers the faces and the routes
// share, and the two server functions. The rules of what may be drawn, and when, are in the database (docs/pending-migrations/cards/141-new-types.sql).
// A variant row is never in packs: it is drawn only through cards_variant_open, and only on its day, for an adult, with the flag on.
import { loadCatalog } from '@/lib/cards/catalog';

import { quizFor } from './new-types-data';
import { QUIZ_REVEAL } from './new-types-reveal';
import { errorOf, fail } from './server';

import type { CatalogCard, PoolCard } from '@/lib/cards/types';
import type { ApiError } from './contract';
import type { Ctx } from './server';

export { FACT_CARDS, NEW_TYPES_ROUTES, QUIZ_CARDS, VARIANT_LABEL, factFor, quizFor } from './new-types-data';


/** The wrong tries a player may make on one quiz card in a Paris day (the SQL says the same: cards_quiz_unlock). */
export const QUIZ_TRIES = 3;

/** One quiz card of the shelf: the question is public, the answer never leaves the database. */
export interface QuizCardView {
  n: number;
  entity: string;
  name: string;
  question: string;
  unlocked: boolean;
  /** Wrong tries left today on this card (3 a day). */
  triesLeft: number;
  /** Set once the card is unlocked: the fact behind the answer and its source. */
  text?: string;
  source?: { label: string; url: string };
}
export interface QuizListResponse { cards: QuizCardView[] }
export interface QuizAnswerRequest { card: number; answer: string; key?: string }
export interface QuizAnswerResponse { ok: boolean; owned: boolean; card: number; triesLeft: number; replayed?: boolean; text?: string; source?: { label: string; url: string } }

/** An answer as the database reads it (cards_quiz_norm): lower case, no leading the, a or an, letters and digits only. */
export function normalizeAnswer(text: string | null | undefined): string {
  return (text ?? '').trim().toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, '');
}

/** The cards of the day as pack candidates: what the pool of a pack adds on the day (lane A's server calls this; see docs/o1/requests/CARDS.md). */
export function variantPoolCards(variants: readonly CatalogCard[] | undefined): PoolCard[] {
  return (variants ?? []).filter((c) => c.variant === 'birthday' || c.variant === 'debut' || c.variant === 'fact').map((c) => ({ n: c.n, kind: c.kind, rarity: c.rarity, entity: c.entity }));
}

const isUuidish = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{8,64}$/i.test(v);

/** GET /api/cards/types/quiz: the quiz cards of the catalog (groups with a question and an open pocket), with what the player did on each. */
export async function listQuiz(c: Ctx): Promise<QuizListResponse> {
  const cat = await loadCatalog(c.now);
  const rows = (cat.retired ?? []).filter((x) => x.variant === 'quiz');
  if (rows.length === 0) return { cards: [] };
  const ns = rows.map((x) => x.n);
  const [own, tries] = await Promise.all([
    c.db.from('cards_owned').select('card_no').eq('user_id', c.userId).in('card_no', ns),
    c.db.from('cards_quiz_tries').select('card_no, day, tries').eq('user_id', c.userId).in('card_no', ns),
  ]);
  const owned = new Set(((own.data ?? []) as Array<{ card_no: number }>).map((r) => r.card_no));
  const day = new Date(c.now).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const used = new Map(((tries.data ?? []) as Array<{ card_no: number; day: string; tries: number }>).map((r) => [r.card_no, r.day === day ? r.tries : 0]));
  const cards: QuizCardView[] = [];
  for (const r of rows) {
    const q = quizFor(r.entity, r.rarity);
    if (!q) continue;
    const unlocked = owned.has(r.n);
    cards.push({
      n: r.n, entity: r.entity, name: r.name, question: q.question, unlocked, triesLeft: Math.max(0, QUIZ_TRIES - (used.get(r.n) ?? 0)),
      ...(unlocked ? { ...(QUIZ_REVEAL[q.entity] ? { text: QUIZ_REVEAL[q.entity]!.text } : {}), source: q.source } : {}),
    });
  }
  return { cards };
}

/** POST /api/cards/types/quiz { card, answer, key }: one try. The database checks the answer and adds the card. */
export async function answerQuiz(c: Ctx, key: string, body: Record<string, unknown>): Promise<QuizAnswerResponse | ApiError> {
  const card = typeof body.card === 'number' && Number.isInteger(body.card) && body.card >= 1 ? body.card : null;
  const answer = typeof body.answer === 'string' ? body.answer : null;
  if (card === null || answer === null || answer.length > 120 || !isUuidish(key)) return fail('bad_request');
  const { data, error } = await c.db.rpc('cards_quiz_unlock', { p_user: c.userId, p_key: key, p_card: card, p_answer: answer, p_now: new Date(c.now).toISOString() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const r = data as { ok: boolean; owned: boolean; tries_left: number; replayed?: boolean };
  const out: QuizAnswerResponse = { ok: r.ok === true, owned: r.owned === true, card, triesLeft: Number(r.tries_left), ...(r.replayed ? { replayed: true } : {}) };
  if (out.owned) {
    const cat = await loadCatalog(c.now);
    const row = (cat.retired ?? []).find((x) => x.n === card);
    const q = row ? quizFor(row.entity, row.rarity) : null;
    if (q) { const t = QUIZ_REVEAL[q.entity]?.text; if (t) out.text = t; out.source = q.source; }
  }
  return out;
}
