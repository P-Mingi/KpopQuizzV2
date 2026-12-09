// INSTA-1 lane D: the real reads of the scheduler (PlanSources), over the service role client, read only. Nothing here writes.
//  - quiz pools: the verified sourced trivia files (offline JSON, no database) and the published quizzes of the Team accounts;
//  - Kpopdle: the idol of a future day comes from the closed bank (dle_schedule); only the five allowed hints and an "is an adult" answer leave this
//    function. The idol's name, id and birth date never leave it and are never stored;
//  - birthdays: idol_birthdays_upcoming(), the only door of the closed birthday table (adult, alive, verified, no flag);
//  - top groups: the sum of the play counts of the published quizzes of each group (paged under the 1000 row cap);
//  - debates: the debate question bank; ideas: insta_ideas accepted without a draft.
import { bankDay, gameNumber } from '@/lib/dle/day';
import { getTeamIds } from '@/lib/editorial/accounts';

import { listIdeas } from '../store';

import { ordinal } from './plan';
import { sourcedPools, teamPool } from './quiz-pool';

import type { Db } from '../store';
import type { BirthdayEntry, DebateQuestion, KpopdleDay, PlanSources, QuizPool } from './types';
import type { TeamQuizRow } from './quiz-pool';

const PAGE = 500;
const DLE_GAME = 'kpopdle-idol';

async function pages<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, maxPages = 20): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < maxPages; i += 1) {
    const { data, error } = await read(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(`insta schedule read: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

async function groupsById(db: Db, ids: readonly number[]): Promise<Map<number, { slug: string; name: string }>> {
  const m = new Map<number, { slug: string; name: string }>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 200) {
    const { data, error } = await db.from('groups').select('id, slug, name').in('id', uniq.slice(i, i + 200));
    if (error) throw new Error(`insta schedule read: ${error.message}`);
    for (const g of (data ?? []) as Array<{ id: number; slug: string; name: string }>) m.set(g.id, { slug: g.slug, name: g.name });
  }
  return m;
}

export function dbSources(db: Db, now: () => Date = () => new Date()): PlanSources {
  return {
    async quizPools() {
      const pools: QuizPool[] = sourcedPools(now().getUTCFullYear());
      const team = [...(await getTeamIds())];
      if (team.length === 0) return pools;
      const { data, error } = await db.from('quizzes').select('id, title, group_id, questions').in('creator_id', team).eq('status', 'published').eq('language', 'en').order('play_count', { ascending: false }).limit(300);
      if (error) throw new Error(`insta schedule read: ${error.message}`);
      const rows = (data ?? []) as Array<{ id: string; title: string; group_id: number; questions: unknown }>;
      const groups = await groupsById(db, rows.map((r) => r.group_id));
      for (const r of rows) {
        const g = groups.get(r.group_id);
        const row: TeamQuizRow | null = g ? { id: r.id, title: r.title, group: g, questions: r.questions } : null;
        const pool = row ? teamPool(row) : null;
        if (pool) pools.push(pool);
      }
      return pools;
    },

    async kpopdleDay(date): Promise<KpopdleDay | null> {
      const game = await db.from('dle_games').select('id, epoch, active').eq('id', DLE_GAME).maybeSingle();
      const g = game.data as { epoch: string | null; active: boolean } | null;
      if (game.error || !g || !g.active || !g.epoch) return null;
      const sched = await db.from('dle_schedule').select('entity_id').eq('game_id', DLE_GAME).eq('bank_day', bankDay(g.epoch, date)).maybeSingle();
      const entityId = (sched.data as { entity_id: string } | null)?.entity_id;
      if (sched.error || !entityId) return null;
      const ent = await db.from('dle_entities').select('attrs').eq('game_id', DLE_GAME).eq('entity_id', entityId).maybeSingle();
      const attrs = (ent.data as { attrs: Record<string, { v?: unknown }> } | null)?.attrs;
      if (ent.error || !attrs) return null;
      const idolId = Number(entityId);
      if (!Number.isInteger(idolId)) return null;
      const idol = await db.from('idols').select('positions, group_id, birth_date').eq('id', idolId).maybeSingle();
      const i = idol.data as { positions: string[] | null; group_id: number; birth_date: string | null } | null;
      if (idol.error || !i) return null;
      // Adult on that day, from the stored date, which is read here and dropped. Unknown date: null (no post).
      let adult: boolean | null = null;
      if (i.birth_date) {
        const b = new Date(`${i.birth_date.slice(0, 10)}T00:00:00Z`);
        const d = new Date(`${date}T00:00:00Z`);
        if (!Number.isNaN(b.getTime())) adult = new Date(Date.UTC(b.getUTCFullYear() + 18, b.getUTCMonth(), b.getUTCDate())).getTime() <= d.getTime();
      }
      const size = await db.from('idols').select('id').eq('group_id', i.group_id).eq('active', true).eq('needs_review', false).limit(100);
      const members = size.error ? null : (size.data ?? []).length;
      const gen = Number((attrs.generation as { v?: unknown } | undefined)?.v);
      const debut = Number((attrs.debut as { v?: unknown } | undefined)?.v);
      const agencyV = (attrs.agency as { v?: unknown } | undefined)?.v;
      const agency = Array.isArray(agencyV) && typeof agencyV[0] === 'string' && agencyV[0].trim() !== '' ? agencyV[0].trim() : null;
      const position = Array.isArray(i.positions) && typeof i.positions[0] === 'string' && i.positions[0].trim() !== '' ? i.positions[0].trim() : null;
      return {
        date,
        gameNo: gameNumber(g.epoch, date),
        adult,
        hints: {
          generation: Number.isInteger(gen) && gen >= 1 && gen <= 5 ? `${ordinal(gen)} Gen` : null,
          debutYear: Number.isInteger(debut) && debut >= 1990 && debut <= 2100 ? debut : null,
          agency,
          position,
          groupSize: members !== null && members >= 1 ? members : null,
        },
      };
    },

    async birthdays(from, days): Promise<BirthdayEntry[]> {
      const { data, error } = await db.rpc('idol_birthdays_upcoming', { p_from: from, p_days: days });
      if (error) throw new Error(`insta schedule read: ${error.message}`);
      const rows = (Array.isArray(data) ? data : []) as Array<{ idol_id: number; month: number; day: number; on_date: string }>;
      if (rows.length === 0) return [];
      const idols = await db.from('idols').select('id, name, group_id, active').in('id', rows.map((r) => r.idol_id));
      if (idols.error) throw new Error(`insta schedule read: ${idols.error.message}`);
      const byId = new Map(((idols.data ?? []) as Array<{ id: number; name: string; group_id: number; active: boolean }>).filter((x) => x.active).map((x) => [x.id, x]));
      const groups = await groupsById(db, [...byId.values()].map((x) => x.group_id));
      const out: BirthdayEntry[] = [];
      for (const r of rows) {
        const idol = byId.get(r.idol_id);
        const g = idol ? groups.get(idol.group_id) : undefined;
        if (idol && g) out.push({ idolId: r.idol_id, idolName: idol.name, groupSlug: g.slug, groupName: g.name, month: Number(r.month), day: Number(r.day), onDate: String(r.on_date).slice(0, 10) });
      }
      return out;
    },

    async topGroupSlugs(n) {
      const rows = await pages<{ group_id: number; play_count: number | null }>((a, b) => db.from('quizzes').select('group_id, play_count').eq('status', 'published').order('id').range(a, b));
      const totals = new Map<number, number>();
      for (const r of rows) totals.set(r.group_id, (totals.get(r.group_id) ?? 0) + (r.play_count ?? 0));
      const top = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n).map(([id]) => id);
      const groups = await groupsById(db, top);
      return top.map((id) => groups.get(id)?.slug).filter((s): s is string => typeof s === 'string');
    },

    async debateQuestions(): Promise<DebateQuestion[]> {
      const { data, error } = await db.from('debate_questions').select('id, question, side_a, side_b').order('id').limit(500);
      if (error) throw new Error(`insta schedule read: ${error.message}`);
      return ((data ?? []) as Array<{ id: string | number; question: string; side_a: string; side_b: string }>).map((r) => ({ id: String(r.id), question: r.question, a: r.side_a, b: r.side_b }));
    },

    async acceptedIdeas() {
      return (await listIdeas(db, 'accepted', 100)).filter((i) => i.post_id === null);
    },
  };
}
