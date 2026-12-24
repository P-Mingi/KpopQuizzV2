// COMMUNITY-V2 CM-3b: the sticker catalogue as the app knows it. A sticker is an id of a closed list of 16 (CM-ST01); a sticker message carries
// the id and nothing else, so there is no image to moderate. This module holds what never changes (ids, order, the generic alt text, the
// unlock rule of each locked sticker) and reads what does change (who has unlocked what) from the answers of the server, which stays the only
// judge of an unlock: the browser never decides that a sticker is open, it only draws what `cm_sticker_list` and `cm_sticker_sync` say.
// No character name anywhere: the alt texts describe the picture in plain words.

import { withBasePath } from '@/lib/site/base-path';

export const STICKER_RULES = [
  'quiz_one_point_short', 'distinct_quizzes_finished', 'distinct_groups_played', 'blind_tests_finished',
  'distinct_days_played', 'daily_puzzles_solved', 'challenges_answered', 'distinct_quizzes_perfect',
] as const;
export type StickerRule = (typeof STICKER_RULES)[number];

export interface StickerDef {
  id: string;
  /** What the picker prints under the picture. */
  name: string;
  /** Plain description of the picture. */
  alt: string;
  /** Free for everyone (rule null) or earned by playing. */
  rule: StickerRule | null;
  threshold: number | null;
  /** How to get it: "Finish 5 different quizzes". */
  label: string;
}

const FREE = 'Free for everyone';

/** The closed list, in display order (the `sort` column of cm_stickers). Eight free, eight to earn. */
export const STICKERS = [
  { id: 'hi', name: 'Hi', alt: 'Black rabbit waving hello', rule: null, threshold: null, label: FREE },
  { id: 'gg', name: 'GG', alt: 'Pink cassette tape giving two thumbs up, with the letters GG', rule: null, threshold: null, label: FREE },
  { id: 'thank-you', name: 'Thank you', alt: 'Pink glow stick smiling with its arms folded, with the letters THX and hearts', rule: null, threshold: null, label: FREE },
  { id: 'sorry', name: 'Sorry', alt: 'Black rabbit with big worried eyes and its hands together', rule: null, threshold: null, label: FREE },
  { id: 'love', name: 'Love', alt: 'Yellow music note hugging a pink heart', rule: null, threshold: null, label: FREE },
  { id: 'laughing', name: 'Haha', alt: 'Black rabbit laughing out loud, with the letters HAHA', rule: null, threshold: null, label: FREE },
  { id: 'crying', name: 'Crying', alt: 'White cloud crying big blue tears', rule: null, threshold: null, label: FREE },
  { id: 'lets-duel', name: "Let's duel", alt: 'Black rabbit in a red cape holding a microphone, with the letters VS', rule: null, threshold: null, label: FREE },
  { id: 'so-close', name: 'So close', alt: 'Yellow music note gritting its teeth, with the words SO CLOSE', rule: 'quiz_one_point_short', threshold: 1, label: 'Miss a perfect quiz score by just 1 point' },
  { id: 'fighting', name: 'Fighting!', alt: 'Pink glow stick in a headband raising a fist', rule: 'distinct_quizzes_finished', threshold: 5, label: 'Finish 5 different quizzes' },
  { id: 'lightstick-wave', name: 'Lightstick wave', alt: 'Yellow music note waving a pink glow stick', rule: 'distinct_groups_played', threshold: 3, label: 'Finish quizzes about 3 different groups' },
  { id: 'jamming', name: 'Jamming', alt: 'Pink cassette tape wearing headphones, with music notes', rule: 'blind_tests_finished', threshold: 3, label: 'Finish 3 blind tests' },
  { id: 'sleepy', name: 'Sleepy', alt: 'White cloud asleep on a yellow moon, with the letters Zz', rule: 'distinct_days_played', threshold: 3, label: 'Play on 3 different days, any days you like' },
  { id: 'shocked', name: 'Shocked', alt: 'Pink cassette tape with wide eyes and both arms up in shock', rule: 'daily_puzzles_solved', threshold: 1, label: 'Solve 1 Kpopdle' },
  { id: 'side-eye', name: 'Side-eye', alt: 'White cloud with its arms crossed, giving a side-eye', rule: 'challenges_answered', threshold: 1, label: 'Play 1 duel someone sent you, win or lose' },
  { id: 'champion', name: 'Champion', alt: 'Black rabbit wearing a crown and holding a golden trophy', rule: 'distinct_quizzes_perfect', threshold: 10, label: 'Get a perfect score on 10 different quizzes' },
] as const satisfies readonly StickerDef[];

export type StickerId = (typeof STICKERS)[number]['id'];
export const STICKER_IDS: readonly StickerId[] = STICKERS.map((s) => s.id);
export const STICKER_COUNT = STICKERS.length;

const BY_ID: ReadonlyMap<string, StickerDef> = new Map(STICKERS.map((s) => [s.id, s]));

export function isStickerId(v: unknown): v is StickerId {
  return typeof v === 'string' && BY_ID.has(v);
}
export function stickerDef(id: StickerId): StickerDef {
  return BY_ID.get(id)!;
}
export const isFree = (id: StickerId): boolean => stickerDef(id).rule === null;

/** The picture of a sticker: 120 px WebP with alpha, served as a plain static file. */
export function stickerSrc(id: StickerId): string {
  return withBasePath(`/community/stickers/${id}.webp`);
}

// ---------------------------------------------------------------------------------------------
// The sticker message: p_kind 'sticker', p_embed {"kind": "sticker", "id": "gg"}, no text (CM-ST02).

export function stickerEmbed(id: StickerId): { kind: 'sticker'; id: StickerId } {
  return { kind: 'sticker', id };
}

/** The sticker of a message, or null: a message of another kind, an embed of another shape, an id outside the closed list (a stale client). */
export function stickerIdOf(m: { kind: string; embed?: unknown }): StickerId | null {
  if (m.kind !== 'sticker') return null;
  const e = m.embed;
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return null;
  const o = e as Record<string, unknown>;
  if (o.kind !== 'sticker' || !isStickerId(o.id)) return null;
  return o.id;
}

// ---------------------------------------------------------------------------------------------
// What the server says. `cm_sticker_list`: every sticker, open or locked for the viewer. `cm_sticker_sync`: the ids earned just now and the
// progress of the others. Both are read defensively: an unknown id or a wrong shape is dropped, never drawn.

export interface StickerState {
  id: StickerId;
  /** Open for this viewer: free for everyone, or earned. */
  unlocked: boolean;
  /** Earned and never opened in the picker: the picker marks it. */
  isNew: boolean;
}
export interface StickerProgress { have: number; need: number }
export interface StickerSync { unlocked: StickerId[]; progress: Partial<Record<StickerId, StickerProgress>> }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The answer of cm_sticker_list as the 16 states, in catalogue order. A sticker the server did not list is locked unless it is free. Null if the answer is not an object with a list. */
export function parseStickerList(json: unknown): StickerState[] | null {
  if (!isObj(json) || !Array.isArray(json.stickers)) return null;
  const seen = new Map<string, Record<string, unknown>>();
  for (const x of json.stickers) if (isObj(x) && isStickerId(x.id)) seen.set(x.id, x);
  return STICKERS.map((d) => {
    const x = seen.get(d.id);
    return { id: d.id, unlocked: d.rule === null || (x?.unlocked === true), isNew: x?.is_new === true && d.rule !== null };
  });
}

/** The answer of cm_sticker_sync. Progress is clamped: have is a whole number from 0 to need, need is the catalogue's threshold. */
export function parseStickerSync(json: unknown): StickerSync | null {
  if (!isObj(json)) return null;
  const unlocked = Array.isArray(json.unlocked) ? json.unlocked.filter((v): v is StickerId => isStickerId(v) && !isFree(v)) : [];
  const progress: Partial<Record<StickerId, StickerProgress>> = {};
  if (isObj(json.progress)) {
    for (const [id, v] of Object.entries(json.progress)) {
      if (!isStickerId(id) || !isObj(v)) continue;
      const need = stickerDef(id).threshold;
      if (need === null || typeof v.have !== 'number' || !Number.isFinite(v.have)) continue;
      progress[id] = { have: Math.min(Math.max(Math.floor(v.have), 0), need), need };
    }
  }
  return { unlocked: [...new Set(unlocked)], progress };
}

/** The states after a sync: the ids it unlocked are open and new. Never takes an unlock back. */
export function applySync(states: readonly StickerState[], sync: StickerSync): StickerState[] {
  const fresh = new Set<string>(sync.unlocked);
  return states.map((s) => (fresh.has(s.id) && !s.unlocked ? { ...s, unlocked: true, isNew: true } : s));
}

export interface PickerGroups { open: StickerState[]; locked: StickerState[] }
export function groupStates(states: readonly StickerState[]): PickerGroups {
  return { open: states.filter((s) => s.unlocked), locked: states.filter((s) => !s.unlocked) };
}

/** The local reading of one rule: earned when the count reaches the threshold. The server computes the count; this only compares. */
export function isEarned(id: StickerId, value: number): boolean {
  const t = stickerDef(id).threshold;
  return t === null || value >= t;
}

/** Share of the way to the unlock, 0 to 99 for a locked sticker. Null when the server gave no number: the picker then draws no bar and no count. */
export function progressPct(p: StickerProgress | undefined): number | null {
  if (!p || p.need < 1) return null;
  return Math.min(99, Math.max(0, Math.floor((p.have / p.need) * 100)));
}
/** "2 of 3", or null without a real number. */
export function progressText(p: StickerProgress | undefined): string | null {
  return p && p.need >= 1 ? `${p.have} of ${p.need}` : null;
}

/** The line of the unlock moment, in the past tense: "You finished 5 different quizzes." One per sticker to earn. */
export const UNLOCK_LINE: Readonly<Record<string, string>> = {
  'so-close': 'You missed a perfect score by just 1 point.',
  fighting: 'You finished 5 different quizzes.',
  'lightstick-wave': 'You finished quizzes about 3 different groups.',
  jamming: 'You finished 3 blind tests.',
  sleepy: 'You played on 3 different days.',
  shocked: 'You solved a Kpopdle.',
  'side-eye': 'You played a duel someone sent you.',
  champion: 'You got a perfect score on 10 different quizzes.',
};
