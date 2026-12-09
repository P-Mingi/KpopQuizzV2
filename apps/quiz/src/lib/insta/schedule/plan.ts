// INSTA-1 lane D: the weekly plan, a pure function. From the slots of insta_slots (the default calendar), the data the scheduler read and what the
// queue already holds, it returns the drafts to create for the week after `now`. It writes nothing and reads nothing.
//
// Default calendar (insta_slots, UTC): feed Monday article, Tuesday quiz, Wednesday Kpopdle, Thursday quiz, Friday explainer, Saturday article, Sunday quiz;
// Stories every day: the Kpopdle hint, the birthdays, the debate (posted by hand: the poll sticker is added in the app).
//
// Rules kept here:
//  - a quiz holds only verified sourced facts and Team quiz questions, every answer with its source; the share of players is null (no per-question helper
//    exists, so the line disappears);
//  - Kpopdle: the five allowed hints, never a birth date or year, never the answer, and no Kpopdle post the day the idol of the day is under 18 or unknown;
//  - birthdays: a month and a day only; a Story every day there is one, a feed post only for the top 30 most played groups and at most 3 a week;
//  - articles and explainers only from accepted ideas, text left empty for the owner (or the AI draft) to write: the source title is never copied;
//  - drafts only. Nothing is approved, nothing is scheduled: the owner approves each one (4 weeks at least).
import { BIRTHDAY_TEMPLATE_BOARD, COLORS, TEMPLATES } from '../contract';

import type { BirthdayPayload, DebatePayload, ExplainerPayload, KpopdlePayload, PostPayload, PostType, PostFormat, QuizColor, QuizPayload, ArticlePayload } from '../contract';
import type { InstaIdeaRow, InstaPostRow, InstaSettingsRow, InstaSlotRow, NewPost } from '../rows';
import type { BirthdayEntry, DebateQuestion, KpopdleDay, QuizCandidate, QuizPool } from './types';

export const QUIZ_QUESTIONS = 5;
export const BIRTHDAY_FEED_MAX_PER_WEEK = 3;
export const TOP_GROUPS = 30;
export const STORY_SPACING_MIN = 20;
/** Times tried, in order, for a birthday feed post (UTC), the first that keeps the gap to every other feed post of the day. */
export const BIRTHDAY_FEED_TIMES = ['15:30', '09:30', '22:00', '06:30'];

export interface PlanInput {
  now: Date;
  slots: readonly InstaSlotRow[];
  settings: Pick<InstaSettingsRow, 'caps' | 'birthday_template'>;
  quizPools: readonly QuizPool[];
  kpopdle: ReadonlyMap<string, KpopdleDay | null>;
  birthdays: readonly BirthdayEntry[];
  topGroups: readonly string[];
  debates: readonly DebateQuestion[];
  ideas: readonly InstaIdeaRow[];
  /** Posts already in the queue (any status): the plan avoids their questions, debates and recent groups. */
  history: readonly Pick<InstaPostRow, 'post_type' | 'payload' | 'status' | 'created_at'>[];
}

export interface PlannedPost {
  post: NewPost;
  /** The idea this draft was made from (the scheduler links it after the insert). */
  ideaId: number | null;
}

export interface Plan {
  weekStart: string;
  weekEnd: string;
  posts: PlannedPost[];
  /** Why a slot got no draft, counted by reason (never a name or a date of birth). */
  skipped: Record<string, number>;
}

const DAY = 86_400_000;
const iso = (d: Date): string => d.toISOString();
const ymd = (d: Date): string => d.toISOString().slice(0, 10);

/** The Monday after `now` (UTC, 00:00): the week the Sunday run fills. A run on a Monday fills the Monday of the week after. */
export function nextWeekStart(now: Date): Date {
  const day = now.getUTCDay() === 0 ? 7 : now.getUTCDay();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (8 - day)));
}

function at(date: string, time: string): Date {
  const [h, m] = time.split(':');
  return new Date(`${date}T${String(h).padStart(2, '0')}:${String(m ?? '00').padStart(2, '0')}:00.000Z`);
}

/** A small stable hash so the position of the right answer does not follow a pattern (and a re-run gives the same cards). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function placeAnswer(c: QuizCandidate): string[] {
  const rest = c.options.filter((o) => o !== c.answer);
  const out = [...rest];
  out.splice(hash(c.text) % (rest.length + 1), 0, c.answer);
  return out;
}

const postHubPath = (slug: string): string => `kpopquiz.org/${slug}-quiz`;
const ordinal = (n: number): string => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

// ---------- quiz ----------

function usedQuestionTexts(history: PlanInput['history']): Set<string> {
  const used = new Set<string>();
  for (const h of history) {
    const p = h.payload as { type?: string; questions?: Array<{ text?: string }> };
    if (h.post_type === 'quiz' && p.type === 'quiz') for (const q of p.questions ?? []) if (q.text) used.add(q.text.trim().toLowerCase());
  }
  return used;
}

function quizPayload(pool: QuizPool, picked: QuizCandidate[], color: QuizColor): QuizPayload {
  return {
    type: 'quiz',
    origin: pool.origin,
    groupSlug: pool.groupSlug,
    groupName: pool.groupName,
    hubPath: postHubPath(pool.groupSlug),
    color,
    coverTitle: `ONLY TRUE ${pool.groupName.toUpperCase()} FANS`,
    questions: picked.map((c, i) => ({ index: i + 1, text: c.text, options: placeAnswer(c), source: `Source: ${c.source}` })),
    answers: picked.map((c, i) => ({ index: i + 1, answer: c.answer, source: c.source, playerPercent: null })),
  };
}

// ---------- the plan ----------

export function planWeek(input: PlanInput): Plan {
  const start = nextWeekStart(input.now);
  const skipped: Record<string, number> = {};
  const skip = (reason: string): void => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  const posts: PlannedPost[] = [];
  const add = (post: NewPost, ideaId: number | null = null): void => { posts.push({ post, ideaId }); };

  const used = usedQuestionTexts(input.history);
  const groupUses = new Map<string, number>();
  for (const h of input.history) {
    const p = h.payload as { type?: string; groupSlug?: string };
    if (h.post_type === 'quiz' && p.groupSlug) groupUses.set(p.groupSlug, (groupUses.get(p.groupSlug) ?? 0) + 1);
  }
  let quizCount = input.history.filter((h) => h.post_type === 'quiz').length;
  const usedDebates = new Set(input.history.filter((h) => h.post_type === 'debate').map((h) => String((h.payload as { question?: string }).question ?? '').trim().toLowerCase()));
  const ideas = [...input.ideas];
  const debates = input.debates.filter((q) => !usedDebates.has(q.question.trim().toLowerCase()));
  const topSet = new Set(input.topGroups.slice(0, TOP_GROUPS));
  const caps = input.settings.caps;
  const feedTimesByDay = new Map<string, number[]>();
  const noteFeed = (date: string, t: Date): void => { feedTimesByDay.set(date, [...(feedTimesByDay.get(date) ?? []), t.getTime()]); };
  const storyCountByDay = new Map<string, number>();
  const noteStory = (date: string): void => { storyCountByDay.set(date, (storyCountByDay.get(date) ?? 0) + 1); };

  const slots = input.slots.filter((s) => s.enabled && s.post_type !== null).slice().sort((a, b) => a.weekday - b.weekday || a.time_utc.localeCompare(b.time_utc));
  const base = (type: PostType, format: PostFormat, key: string, slot: InstaSlotRow, when: Date, payload: PostPayload, extra: Partial<NewPost> = {}): NewPost => ({
    dedupe_key: key, post_type: type, format, status: 'draft', template: TEMPLATES[type][0] ?? null, payload, numbers: {}, caption: '', hashtags: [],
    publish_mode: 'api', slot_id: slot.id, scheduled_at: iso(when), ...extra,
  });

  for (const slot of slots) {
    const date = ymd(new Date(start.getTime() + (slot.weekday - 1) * DAY));
    const when = at(date, slot.time_utc.slice(0, 5));
    const type = slot.post_type as PostType;

    if (slot.lane === 'feed') {
      noteFeed(date, when);
      if (type === 'quiz') {
        const pools = [...input.quizPools]
          .map((p, i) => ({ p, i, // The question card draws exactly 4 options (compose refuses other counts): a 3-option candidate would give a draft nobody can approve.
            free: p.candidates.filter((c) => c.options.length === 4 && !used.has(c.text.trim().toLowerCase())) }))
          .filter((x) => x.free.length >= QUIZ_QUESTIONS - 1)
          .sort((a, b) => (groupUses.get(a.p.groupSlug) ?? 0) - (groupUses.get(b.p.groupSlug) ?? 0) || a.i - b.i);
        const pick = pools[0];
        if (!pick) { skip('quiz_no_fresh_facts'); continue; }
        const chosen = pick.free.slice(0, QUIZ_QUESTIONS);
        for (const c of chosen) used.add(c.text.trim().toLowerCase());
        groupUses.set(pick.p.groupSlug, (groupUses.get(pick.p.groupSlug) ?? 0) + 1);
        const color = COLORS[quizCount % COLORS.length] as QuizColor;
        quizCount += 1;
        add(base('quiz', 'carousel', `sched:quiz:${date}`, slot, when, quizPayload(pick.p, chosen, color), { color }));
      } else if (type === 'kpopdle') {
        const day = input.kpopdle.get(date) ?? null;
        const why = kpopdleRefusal(day);
        if (why || !day) { skip(why ?? 'kpopdle_no_day'); continue; }
        add(base('kpopdle', 'single', `sched:kpopdle:feed:${date}`, slot, when, kpopdlePayload(day, false)));
      } else if (type === 'article' || type === 'explainer') {
        const idea = ideas.shift();
        if (!idea) { skip('no_accepted_idea'); continue; }
        add(base(type, 'carousel', `sched:${type}:idea:${idea.id}`, slot, when, type === 'article' ? articlePayload(idea, date) : explainerPayload(idea),
          { idea_id: idea.id, publish_mode: 'manual' }), idea.id);
      }
      continue;
    }

    // Stories
    if (type === 'kpopdle') {
      const day = input.kpopdle.get(date) ?? null;
      const why = kpopdleRefusal(day);
      if (why || !day) { skip(why ?? 'kpopdle_no_day'); continue; }
      noteStory(date);
      add(base('kpopdle', 'story', `sched:kpopdle:story:${date}`, slot, when, kpopdlePayload(day, true)));
    } else if (type === 'debate') {
      const q = debates.shift();
      if (!q) { skip('no_debate_question'); continue; }
      noteStory(date);
      add(base('debate', 'story', `sched:debate:${date}`, slot, when, debatePayload(q, date), { publish_mode: 'manual' }));
    } else if (type === 'birthday') {
      const today = input.birthdays.filter((b) => b.onDate === date).sort((a, b) => rank(input.topGroups, a.groupSlug) - rank(input.topGroups, b.groupSlug) || a.idolId - b.idolId);
      const room = Math.max(0, caps.story_per_day - slots.filter((s) => s.lane === 'story' && s.post_type !== 'birthday' && s.weekday === slot.weekday).length);
      today.forEach((b, k) => {
        if (k >= room) { skip('birthday_story_over_daily_cap'); return; }
        const t = new Date(when.getTime() + k * STORY_SPACING_MIN * 60_000);
        noteStory(date);
        add(base('birthday', 'story', `sched:birthday:story:${b.idolId}:${b.onDate}`, slot, t, birthdayPayload(b, 'story'),
          { template: BIRTHDAY_TEMPLATE_BOARD[input.settings.birthday_template] ?? TEMPLATES.birthday[0] ?? null }));
      });
    }
  }

  // Birthday feed posts: top 30 groups only, 3 a week at most, best ranked first.
  const feedBirthdays = input.birthdays
    .filter((b) => topSet.has(b.groupSlug) && b.onDate >= ymd(start) && b.onDate < ymd(new Date(start.getTime() + 7 * DAY)))
    .sort((a, b) => rank(input.topGroups, a.groupSlug) - rank(input.topGroups, b.groupSlug) || a.onDate.localeCompare(b.onDate) || a.idolId - b.idolId);
  const anySlot = slots.find((s) => s.lane === 'feed') ?? slots[0];
  let feedBirthdayCount = 0;
  for (const b of feedBirthdays) {
    if (feedBirthdayCount >= BIRTHDAY_FEED_MAX_PER_WEEK) { skip('birthday_feed_over_weekly_cap'); continue; }
    const times = feedTimesByDay.get(b.onDate) ?? [];
    if (times.length >= caps.feed_per_day) { skip('birthday_feed_over_daily_cap'); continue; }
    const gap = caps.min_gap_hours * 3_600_000;
    const t = BIRTHDAY_FEED_TIMES.map((x) => at(b.onDate, x)).find((c) => times.every((o) => Math.abs(o - c.getTime()) >= gap));
    if (!t || !anySlot) { skip('birthday_feed_no_free_time'); continue; }
    noteFeed(b.onDate, t);
    feedBirthdayCount += 1;
    add(base('birthday', 'single', `sched:birthday:feed:${b.idolId}:${b.onDate}`, anySlot, t, birthdayPayload(b, 'feed'),
      { template: BIRTHDAY_TEMPLATE_BOARD[input.settings.birthday_template] ?? TEMPLATES.birthday[0] ?? null, slot_id: null }));
  }

  return { weekStart: iso(start), weekEnd: iso(new Date(start.getTime() + 7 * DAY)), posts, skipped };
}

const rank = (top: readonly string[], slug: string): number => { const i = top.indexOf(slug); return i < 0 ? 999 : i; };

// ---------- payloads ----------

/** null when a Kpopdle post may be drafted for the day. Under 18 or unknown: no post (fail closed). */
export function kpopdleRefusal(day: KpopdleDay | null): string | null {
  if (!day) return 'kpopdle_no_day';
  if (day.adult !== true) return 'kpopdle_idol_not_adult_or_unknown';
  const h = day.hints;
  const n = [h.generation, h.debutYear, h.agency, h.position, h.groupSize].filter((v) => v !== null).length;
  return n >= 2 ? null : 'kpopdle_too_few_hints';
}

function kpopdlePayload(day: KpopdleDay, story: boolean): KpopdlePayload {
  const h = day.hints;
  const clues: Array<[string, string]> = [];
  if (h.generation) clues.push(['GENERATION', h.generation]);
  if (h.debutYear !== null) clues.push(['DEBUT YEAR', String(h.debutYear)]);
  if (h.agency) clues.push(['AGENCY', h.agency]);
  if (h.position) clues.push(['POSITION', h.position]);
  if (h.groupSize !== null) clues.push(['GROUP SIZE', String(h.groupSize)]);
  const first = clues[0] as [string, string];
  return {
    type: 'kpopdle',
    gameNo: day.gameNo,
    // The five allowed hints and nothing else: no field exists for a birth date, a birth year or the answer.
    hints: { generation: h.generation, debutYear: h.debutYear, agency: h.agency, position: h.position, groupSize: h.groupSize },
    story: story ? { hintIndex: 1, hintCount: Math.min(3, clues.length), clueLabel: first[0], clueValue: first[1], nextHintAtUtc: null } : null,
    playUrl: 'bunnyverse.org/kpopdle',
    // kpopdleRefusal() already refused a minor or an unknown age: a draft exists only for an adult idol of the day.
    idolIsMinor: false,
  };
}

const IDEA_SOURCE_NAME: Readonly<Record<InstaIdeaRow['source'], string>> = { yg_life_rss: 'YG Life', hello82_atom: 'hello82', gdelt: 'GDELT' };

function sourceOf(idea: InstaIdeaRow): { name: string; url: string } {
  let name = IDEA_SOURCE_NAME[idea.source];
  if (idea.source === 'gdelt') { try { name = new URL(idea.source_url).hostname.replace(/^www\./, ''); } catch { /* keep GDELT */ } }
  return { name, url: idea.source_url };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateLabel = (isoDay: string): string => { const d = new Date(`${isoDay.slice(0, 10)}T00:00:00Z`); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

/** Our words are left to the owner (or the AI draft of lane C): the title and the summary start empty, so a source title is never copied. */
function articlePayload(idea: InstaIdeaRow, fallbackDay: string): ArticlePayload {
  const s = sourceOf(idea);
  return {
    type: 'article', title: '', summary: '', tag: 'NEWS', source: { name: s.name, url: s.url, dateLabel: dateLabel(idea.source_date ?? fallbackDay) },
    hubLine: null, hubPath: 'kpopquiz.org', image: null, draftedBy: 'owner',
  };
}

function explainerPayload(idea: InstaIdeaRow): ExplainerPayload {
  const s = sourceOf(idea);
  return { type: 'explainer', topic: '', slides: [], source: { name: s.name, url: s.url }, hubPath: 'kpopquiz.org', image: null, draftedBy: 'owner' };
}

function birthdayPayload(b: BirthdayEntry, placement: 'feed' | 'story'): BirthdayPayload {
  return { type: 'birthday', idolId: b.idolId, idolName: b.idolName, groupSlug: b.groupSlug, groupName: b.groupName, month: b.month, day: b.day, photo: null, hubPath: postHubPath(b.groupSlug), placement };
}

function debatePayload(q: DebateQuestion, date: string): DebatePayload {
  return { type: 'debate', question: q.question, optionA: q.a, optionB: q.b, dateLabel: dateLabel(date), stickerText: { a: q.a, b: q.b }, hubPath: 'kpopquiz.org' };
}

export { ordinal };
