// INSTA-1: the shared contract of the Instagram lot. Lanes B (rendering), C (admin panel) and D (publishing, scheduler) import ONLY from here
// and from store.ts. Pure types and constants: no import of next, no server-only, safe in a client component too.
//
// The SQL is docs/pending-migrations/insta/001-insta-core.sql. Every payload below is what insta_posts.payload holds for its post_type.
// Rules baked into the shapes (lot prompt, DECISIONS):
//  - a number is printed only when its helper gave a value: null means the line disappears (never an estimate);
//  - no birth date, no birth year, no age anywhere: a birthday payload carries a month and a day only;
//  - Kpopdle hints are the five allowed ones, never the answer of the day;
//  - an article carries our own words, a named source, and never the source text or photo;
//  - player text is English, with no em dash, en dash, ellipsis or emoji.

export const POST_TYPES = ['quiz', 'kpopdle', 'article', 'explainer', 'birthday', 'debate'] as const;
export type PostType = (typeof POST_TYPES)[number];

/** carousel: feed carousel of up to 10 slides; single: one feed image; story: 1080x1920. */
export const POST_FORMATS = ['carousel', 'single', 'story'] as const;
export type PostFormat = (typeof POST_FORMATS)[number];
export type Lane = 'feed' | 'story';
export const laneOf = (format: PostFormat): Lane => (format === 'story' ? 'story' : 'feed');

export const STATUSES = ['draft', 'to_approve', 'scheduled', 'published', 'published_by_hand', 'failed', 'rejected'] as const;
export type PostStatus = (typeof STATUSES)[number];
/** published and published_by_hand never change status again (a SQL trigger enforces it). */
export const FINAL_STATUSES: readonly PostStatus[] = ['published', 'published_by_hand'];

/**
 * Who moves a post where. Every move is one conditional update (store.transitionPost: `where id = $1 and status = any($from)`).
 * An edit of caption, payload or media after approval sends the post back to `draft` (what is published is what the owner approved).
 */
export const TRANSITIONS: Readonly<Record<PostStatus, readonly PostStatus[]>> = {
  draft: ['to_approve', 'rejected'],
  to_approve: ['draft', 'scheduled', 'rejected', 'published_by_hand'],
  scheduled: ['draft', 'to_approve', 'published', 'published_by_hand', 'failed', 'rejected'],
  failed: ['draft', 'scheduled', 'rejected', 'published_by_hand'],
  rejected: ['draft'],
  published: [],
  published_by_hand: [],
};
export const canTransition = (from: PostStatus, to: PostStatus): boolean => TRANSITIONS[from].includes(to);

export const COLORS = ['pink', 'violet', 'teal'] as const;
export type QuizColor = (typeof COLORS)[number];
/** The board each color comes from: quiz-1-bunnypop (pink), quiz-1-bunnypop-v2 (violet), quiz-1-bunnypop-v3 (teal). */
export const QUIZ_BOARD: Readonly<Record<QuizColor, string>> = { pink: 'quiz-1-bunnypop', violet: 'quiz-1-bunnypop-v2', teal: 'quiz-1-bunnypop-v3' };

/** Template ids = the prototype boards. The default of each post type is the first entry. */
export const TEMPLATES: Readonly<Record<PostType, readonly string[]>> = {
  quiz: ['quiz-1-bunnypop'],
  kpopdle: ['dle-2-hints'],
  article: ['news-2-bunnypop'],
  explainer: ['news-5-explainer'],
  birthday: ['bday-2-bunnypop', 'bday-1-calendar', 'bday-3-neon', 'bday-4-photocard', 'bday-5-debutday'],
  debate: ['story-2-debate-poll'],
};
/** insta_settings.birthday_template stores bday-1 .. bday-5; this maps it to the board. */
export const BIRTHDAY_TEMPLATE_BOARD: Readonly<Record<string, string>> = {
  'bday-1': 'bday-1-calendar', 'bday-2': 'bday-2-bunnypop', 'bday-3': 'bday-3-neon', 'bday-4': 'bday-4-photocard', 'bday-5': 'bday-5-debutday',
};

/** Types that always need the owner's tap, whatever insta_settings.auto_types says (a SQL check keeps article, explainer, birthday and debate out). */
export const ALWAYS_APPROVED: readonly PostType[] = ['article', 'explainer', 'birthday', 'debate'];
/** Types the owner may switch to automatic after the first 4 weeks. */
export const AUTO_ALLOWED: readonly PostType[] = ['quiz', 'kpopdle'];
/** publish_mode 'manual': the post goes out from the Instagram app (the debate sticker, a Canva export). */
export type PublishMode = 'api' | 'manual';

export const MAX_CAPTION = 2200;
export const MAX_HASHTAGS = 5;
export const MAX_CAROUSEL = 10;

// ---------- one slot of the calendar (insta_slots) ----------

export interface SlotShape {
  id: number;
  /** ISO weekday: 1 Monday ... 7 Sunday. */
  weekday: number;
  /** 'HH:MM' or 'HH:MM:SS', UTC. */
  timeUtc: string;
  lane: Lane;
  /** The default post type of the slot; null = any. */
  postType: PostType | null;
  label: string | null;
  enabled: boolean;
}

// ---------- images and their rights ----------

/** Every image on a card comes from one of these. A quiz cover, a group logo, an MV still or a file of public/idols is never one. */
export interface ImageCredit {
  assetId: number;
  /** 'commons' or 'owner_upload' (insta_assets.kind). */
  kind: 'commons' | 'owner_upload';
  author: string;
  licence: 'cc0' | 'public_domain' | 'cc_by' | 'cc_by_sa' | 'owner';
  sourceUrl: string | null;
  /** The credit line printed on the card, "Photo: <author>, <licence>". */
  creditLine: string;
}

// ---------- payloads (insta_posts.payload), one per post_type ----------

/** A figure printed on a card: the helper output and its read time, null when the helper gave nothing (the line then disappears). */
export interface PrintedNumber {
  value: number;
  printed: string;
  helper: string;
  readAt: string;
}

export interface QuizQuestionSlide {
  index: number;
  text: string;
  /** 2 to 4 options, in the order printed. */
  options: readonly string[];
  /** Short source line, "Source: Wikipedia, Billboard". Required: a fact without a source is not used. */
  source: string;
}
export interface QuizAnswer {
  index: number;
  /** The right option, as printed on the question slide. */
  answer: string;
  /** Where the fact comes from (a trivia file entry with status verified, or a Team quiz). */
  source: string;
  /** Share of players who got it right, from a helper. null: the line disappears. */
  playerPercent: number | null;
}
export interface QuizPayload {
  type: 'quiz';
  /** The quiz or trivia file this comes from. */
  origin: { kind: 'trivia' | 'team_quiz'; id: string };
  groupSlug: string;
  /** Printed on the cover, upper case by the template. */
  groupName: string;
  /** The path printed on the cards: the hub of the group, "kpopquiz.org/illit-quiz". */
  hubPath: string;
  color: QuizColor;
  /** Cover big line, "ONLY TRUE <GROUP> FANS". */
  coverTitle: string;
  questions: readonly QuizQuestionSlide[];
  /** Last slide. */
  answers: readonly QuizAnswer[];
}

/** The five hints allowed on a Kpopdle card. The birth date, the birth year and the answer of the day are not fields: they cannot be passed. */
export interface KpopdleHints {
  generation: string | null;
  debutYear: number | null;
  agency: string | null;
  position: string | null;
  groupSize: number | null;
}
export interface KpopdlePayload {
  type: 'kpopdle';
  /** Game number, "KPOPDLE #NNN". */
  gameNo: number;
  /** The hints shown on the post card. */
  hints: KpopdleHints;
  /** Story 1080x1920: one hint per Story, "HINT 1 OF 3". */
  story: { hintIndex: number; hintCount: number; clueLabel: string; clueValue: string; nextHintAtUtc: string | null } | null;
  /** The play URL printed, "bunnyverse.org/kpopdle". */
  playUrl: string;
  /**
   * Whether the idol of the day is under 18. The scheduler writes `false` (it refuses a minor or an unknown age before a draft exists). Anything but `false`
   * (true, null, or a field that is missing) makes compose and the renderer refuse: no Kpopdle post the day the idol of the day is under 18.
   * Never the age, the birth date or the idol: a yes/no and nothing else.
   */
  idolIsMinor: boolean | null;
}

export interface ArticlePayload {
  type: 'article';
  /** Our title, 60 characters at most. */
  title: string;
  /** Our summary, 2 to 4 lines, in our words. */
  summary: string;
  /** Small tag on the card, "AWARD WIN". */
  tag: string;
  /** The source is named on the card; the link goes in the Story. Never the source text or photo. */
  source: { name: string; url: string; dateLabel: string };
  /** Optional line, "N,NNN plays this week", from a helper. */
  hubLine: PrintedNumber | null;
  hubPath: string;
  /** The image slot of the first slide. null: left transparent for the Canva export. */
  image: ImageCredit | null;
  /** Where the draft came from: 'ai' (INSTA_AI_DRAFTS, to be read by the owner) or 'owner'. */
  draftedBy: 'ai' | 'owner';
}

export interface ExplainerSlide {
  heading: string;
  body: string;
  /** Optional small source line, "Source: official schedule". */
  source: string | null;
  /** Optional fields of the inner slide board (news-5b): the run-up grid (7 per row, 14 at most), its note, the tip and the example title. The owner writes them in the panel. */
  cells?: ExplainerCell[];
  cellsNote?: string;
  tip?: string;
  exampleTitle?: string;
}
export interface ExplainerCell {
  day: string;
  note?: string;
  kind?: 'beat' | 'final';
}
export interface ExplainerPayload {
  type: 'explainer';
  /** "a K-pop <topic> Explained in 4 slides". */
  topic: string;
  slides: readonly ExplainerSlide[];
  source: { name: string; url: string } | null;
  hubPath: string;
  image: ImageCredit | null;
  draftedBy: 'ai' | 'owner';
}

/** Day and month only. No year, no age: the type has no field for them. */
export interface BirthdayPayload {
  type: 'birthday';
  idolId: number;
  /** Stage name as the roster has it. */
  idolName: string;
  groupSlug: string;
  groupName: string;
  month: number;
  day: number;
  /** A Commons photo with its credit, or the owner's; null: the text version of the same template. */
  photo: ImageCredit | null;
  hubPath: string;
  /** feed (top 30 groups, 3 a week at most) or story (every day there is one). */
  placement: 'feed' | 'story';
}

export interface DebatePayload {
  type: 'debate';
  question: string;
  optionA: string;
  optionB: string;
  /** "7 December". */
  dateLabel: string;
  /** Posted by hand: the poll sticker is added in the app. The panel shows the text to copy into the sticker. */
  stickerText: { a: string; b: string };
  hubPath: string;
}

export type PostPayload = QuizPayload | KpopdlePayload | ArticlePayload | ExplainerPayload | BirthdayPayload | DebatePayload;
export type PayloadOf<T extends PostType> = Extract<PostPayload, { type: T }>;

const PAYLOAD_TYPES: ReadonlySet<string> = new Set(POST_TYPES);
/** A cheap runtime guard (the table stores jsonb): the payload says which post_type it is for. Field-level checks belong to each lane. */
export function payloadMatches(postType: PostType, payload: unknown): payload is PostPayload {
  if (typeof payload !== 'object' || payload === null) return false;
  const t = (payload as { type?: unknown }).type;
  return typeof t === 'string' && PAYLOAD_TYPES.has(t) && t === postType;
}

/** A birthday payload must never carry a year, an age or a full date: used by the renderer, the caption builder and the tests. */
export function birthdayPayloadIsClean(p: BirthdayPayload): boolean {
  const keys = Object.keys(p).join(',').toLowerCase();
  return !/year|age|birth|date/.test(keys) && Number.isInteger(p.month) && p.month >= 1 && p.month <= 12 && Number.isInteger(p.day) && p.day >= 1 && p.day <= 31;
}

// ---------- settings ----------

export interface InstaCaps {
  feed_per_day: number;
  story_per_day: number;
  min_gap_hours: number;
}
export type AutoTypes = Partial<Record<PostType, boolean>>;

/** The log kinds and outcomes (insta_log). */
export const LOG_KINDS = ['prepare', 'plan', 'render', 'publish', 'insights', 'token', 'ai', 'birthdays', 'admin'] as const;
export type LogKind = (typeof LOG_KINDS)[number];
export type LogOutcome = 'ok' | 'dry' | 'skip' | 'fail';
