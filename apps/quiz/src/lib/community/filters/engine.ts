// The community filter engine (plan 9.2, 11.1 step 3, 17.4 steps 4 and 7). One entry point per
// kind of text, called by the write routes before any RPC; pure and synchronous. The caller loads
// the term lists, the entity names, the titles and the link list (and caches them).
//
//   filterText(text, ctx)          chat message, event message, post, comment, GIF alt text
//   filterGifQuery(q, ctx)         a GIF search word (route 422 `term_blocked`, `care` for self-harm)
//   filterGifMeta(item, ctx)       a GIF result's title, tags and alt (the item is dropped on any hit)
//
// Order of work: normalise (normalise.ts, banned-match), then contact, grooming, abuse, sexual_idol, doxxing, links, scam, spam,
// sasaeng, private_life, rumour, self_harm, lyrics. Inside a category the strongest action wins (block, hold, care, flag), not the
// first row; across categories block beats hold beats care beats flag. The verdict is the winner's, `hits` lists every category that
// fired, and `care` is true whenever a self-harm term fired, so the card is shown even when the text itself is refused.
//
// AUTOMOD-1 modes: a hit whose rule (`ruleMode(reason, ctx.ruleModes)`) or whose term row is in `shadow` goes to `result.shadow` and
// changes nothing; a rule in `off` is dropped. `ctx.night` turns a stored flag of P0 or P1 into a hold (LOT-F F2: only P0 and P1 are held without a moderator).

import { MENTIONS_PER_MESSAGE } from '../limits';

import { findContact } from './contact';
import { OWN_AFTER, OWN_BEFORE, PARTNER_WORDS, POSSESSIVE_ONLY, SASAENG_CUES, WEAK_SASAENG } from './cues';
import { PROTECTED_TITLES } from './defaults';
import { findAgeProbes } from './age';
import { findFamilies } from './families';
import { findCredentialVote } from './g5';
import { findGrooming, findSignsIn, GROUP_WORDS, secretNoun } from './grooming';
import { findLyrics } from './lyrics';
import { CARE_CARD, FILTER_MESSAGES } from './messages';
import { duplicateKey, fold, spanOf, tokenise } from './normalise';
import { allowedDomains, disallowedLinks, extractLinks } from './links';
import { glyphNameNear, liveTerms, namesOf, nearestName, scanText, termCount } from './proximity';
import { ruleMode } from './rules';
import { isCohortTalk, isCondemnation, isHelpPost, isIdolAgeTalk, isInsultTalk, isNegatedSelfHarm, isOwnTradeStory, isRecoveryCount, isRecoveryStory, isReportedInsult, isSafetyAdvice, isStayHere, isWarning, tellsAdultText } from './safety';
import { findSpam } from './spam';

import type { HayScan, Occurrence, TermOccurrence } from './proximity';
import type {
  FilterCategory,
  FilterChannelKind,
  FilterContext,
  FilterEscalation,
  FilterHit,
  FilterNames,
  FilterRepeat,
  FilterResult,
  FilterRule,
  FilterSpan,
  FilterTermRow,
  FilterTermSet,
  FilterVerdictKind,
  GifFilterContext,
  GifMetaInput,
  QueuePriority,
  RuleMode,
  Tier,
} from './types';
import type { SiteId } from '@/lib/site/types';

const RULE: Record<FilterCategory, FilterRule | null> = {
  abuse: 'R1',
  sexual_idol: 'R4',
  private_life: 'R2',
  sasaeng: 'R3',
  contact: 'R6',
  self_harm: null,
  lyrics: 'R7',
  link: 'R7',
  spam: 'R9',
  gif_term: null,
  grooming: 'R6',
  doxxing: 'R2',
  scam: 'R9',
  rumour: 'R2',
};

/** Queue priority when the item is stored (hold, care, flag). A block stores nothing: no priority. Grooming depends on the verdict. */
const STORED_PRIORITY: Record<FilterCategory, QueuePriority> = {
  abuse: 'P1',
  sexual_idol: 'P1',
  private_life: 'P2',
  sasaeng: 'P0',
  contact: 'P1',
  self_harm: 'P0',
  lyrics: 'P3',
  link: 'P3',
  spam: 'P2',
  gif_term: 'P3',
  grooming: 'P1',
  doxxing: 'P1',
  scam: 'P2',
  rumour: 'P2',
};

/** Grooming: a hold is P0 (a human reads it today), a flag P1 (owner, 13/12). */
function priorityFor(category: FilterCategory, verdict: FilterHit['verdict']): QueuePriority {
  if (category === 'grooming') return verdict === 'hold' ? 'P0' : 'P1';
  return STORED_PRIORITY[category];
}

const REPEAT: Partial<Record<FilterCategory, FilterRepeat>> = {
  contact: { hits: 3, hours: 24, priority: 'P1' },
  spam: { hits: 2, hours: 24, priority: 'P2' },
};

const CATEGORY_ORDER: FilterCategory[] = ['contact', 'grooming', 'abuse', 'sexual_idol', 'doxxing', 'link', 'scam', 'spam', 'sasaeng', 'private_life', 'rumour', 'self_harm', 'lyrics', 'gif_term'];
const VERDICT_RANK: Record<Exclude<FilterVerdictKind, 'pass'>, number> = { block: 0, hold: 1, care: 2, flag: 3 };
const PRIORITY_RANK: Record<QueuePriority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** In a GIF search the ambiguous sexual words still need a name near them. */
const GIF_NEAR_ONLY = new Set(['lemon', 'thirst', 'thirsty']);

export const PASS: FilterResult = Object.freeze({
  verdict: 'pass',
  category: null,
  rule: null,
  priority: null,
  spans: [],
  term: null,
  reason: null,
  message: null,
  repeat: null,
  care: false,
  hits: [],
}) as FilterResult;

/** AM1-08: the time one message may take in the engine. The normal worst case is a few milliseconds; past this the engine holds the text.
 *  This is the cap of the chat (`chat` and `event`: the check is synchronous in the room, a message is at most a few hundred characters).
 *  Everything else (a post, a comment, a bio, a GIF alt, the staff room, admin replays) allows `FILTER_BUDGET_MS_PER_1000_CHARS` per started
 *  1000 characters of the text, never less than `FILTER_BUDGET_MS`: the engine is linear in the length, so a long benign post is judged
 *  and never held for its length alone (20000 characters = 200 ms). A caller passes `budgetMs: filterBudgetMs(channel, length)`; with no `budgetMs` the engine has no cap. */
export const FILTER_BUDGET_MS = 10;
export const FILTER_BUDGET_MS_PER_1000_CHARS = 10;

/** The budget of one text on one channel (see `FILTER_BUDGET_MS`). */
export function filterBudgetMs(channel: FilterChannelKind, length: number): number {
  if (channel === 'chat' || channel === 'event' || channel === 'dm') return FILTER_BUDGET_MS;
  return Math.max(FILTER_BUDGET_MS, Math.ceil(length / 1000) * FILTER_BUDGET_MS_PER_1000_CHARS);
}

interface Opts {
  site: SiteId;
  channel: FilterChannelKind;
  tier: Tier;
  terms: FilterTermSet;
  names: FilterNames;
  titles: readonly string[];
  linkAllow?: FilterContext['linkAllow'] | undefined;
  recentKeys?: readonly string[] | undefined;
  recentTexts?: readonly string[] | undefined;
  nearbyText?: string | undefined;
  ruleModes?: FilterContext['ruleModes'] | undefined;
  night?: boolean | undefined;
  recipient?: FilterContext['recipient'] | undefined;
  author?: FilterContext['author'] | undefined;
  now?: (() => number) | undefined;
  budgetMs?: number | undefined;
  coldPause?: boolean | undefined;
  /** A GIF search word or a GIF result text: no links, lyrics, mentions or duplicates. */
  gif: boolean;
}

type Act = Exclude<FilterVerdictKind, 'pass'>;

function holdMessage(channel: FilterChannelKind): string {
  return channel === 'board' || channel === 'comment' ? FILTER_MESSAGES.heldPost : FILTER_MESSAGES.heldMessage;
}

function messageFor(verdict: FilterHit['verdict'], category: FilterCategory, opts: Opts, override?: string): string | null {
  if (override) return override;
  if (opts.gif) return verdict === 'care' ? CARE_CARD.text : verdict === 'flag' ? null : FILTER_MESSAGES.gifTermBlocked;
  switch (verdict) {
    case 'block':
      return category === 'contact' ? FILTER_MESSAGES.contact : category === 'spam' ? FILTER_MESSAGES.spam : FILTER_MESSAGES.blockedTerm;
    case 'hold':
      return holdMessage(opts.channel);
    case 'care':
      return CARE_CARD.text;
    default:
      return null;
  }
}

function hit(
  opts: Opts,
  category: FilterCategory,
  asked: FilterHit['verdict'],
  reason: string,
  spans: readonly FilterSpan[],
  term: string | null,
  messageOverride?: string,
): FilterHit {
  let verdict = asked;
  let priority = verdict === 'block' ? null : priorityFor(category, verdict);
  // MOD2, night: nobody reads the queue in time, so a flag of P0 or P1 (LOT-F F2: not P2) that would wait becomes a hold (the normal hold message, no time promise).
  if (opts.night && verdict === 'flag' && priority && PRIORITY_RANK[priority] <= PRIORITY_RANK.P1) {
    verdict = 'hold';
    priority = priorityFor(category, 'hold');
  }
  return {
    verdict,
    category,
    rule: RULE[category],
    priority,
    spans,
    term,
    reason,
    message: messageFor(verdict, category, opts, messageOverride),
    repeat: verdict === 'block' ? (REPEAT[category] ?? null) : null,
  };
}

/** The strongest of several actions: block, hold, care, flag. */
function strongest(acts: readonly Act[]): Act {
  return acts.reduce((a, b) => (VERDICT_RANK[b] < VERDICT_RANK[a] ? b : a));
}

interface Fired {
  row: FilterTermRow;
  start: number;
  end: number;
  name: Occurrence | null;
}

const isShadowRow = (f: Fired): boolean => f.row.mode === 'shadow';

const HANGUL = /[가-힣]/;
const CUES_LATIN: ReadonlySet<string> = new Set(SASAENG_CUES.filter((c) => !HANGUL.test(c)));
const CUES_HANGUL = SASAENG_CUES.filter((c) => HANGUL.test(c));

/** A time or place word outside the occurrence: "tonight", "which", "room", "어디". */
function hasCue(h: HayScan, o: Occurrence): boolean {
  return h.toks.some((t, i) => (i < o.from || i > o.to) && (CUES_LATIN.has(t.w) || CUES_HANGUL.some((c) => t.w.startsWith(c))));
}

// F4: "which hotel did run bts film in": a place named as a filming location is trivia. It stops being trivia when a time or a room comes with it ("filming at the hotel tonight").
const FILM_WORDS: ReadonlySet<string> = new Set(['film', 'filmed', 'filming', 'tourne', 'tournage', 'tourner', 'filme', 'filmado', 'filmaron', 'grabaron', 'grabado', 'rodaron', 'rodaje', 'gravaram', 'gravado', 'filmaram', 'filmagem', 'syuting', 'shooting']);
const QUESTION_CUES: ReadonlySet<string> = new Set(['which', 'where', 'quel', 'quelle', 'donde', 'onde', 'dimana', '어디', '어느']);
const STRICT_LATIN: ReadonlySet<string> = new Set([...CUES_LATIN].filter((c) => !QUESTION_CUES.has(c)));
const STRICT_HANGUL = CUES_HANGUL.filter((c) => !QUESTION_CUES.has(c));
function filmingTalk(h: HayScan, o: Occurrence): boolean {
  let film = false;
  for (let i = 0; i < h.toks.length; i++) {
    if (i >= o.from && i <= o.to) continue;
    const w = h.toks[i]!.w;
    if (FILM_WORDS.has(w) || w.startsWith('촬영')) film = true;
    else if (STRICT_LATIN.has(w) || STRICT_HANGUL.some((c) => w.startsWith(c))) return false;
  }
  return film;
}

/** A name right before the word, or a name and "s" ("Felix's mom", "정국 엄마"). */
function attachedToName(h: HayScan, o: Occurrence): boolean {
  return h.names.some((n) => n.to === o.from - 1 || (n.to === o.from - 2 && h.toks[o.from - 1]?.w === 's'));
}

/** "my boyfriend", "Mon copain", "pacar aku": the fan's own partner. */
function ownPartner(h: HayScan, o: Occurrence): boolean {
  const prev = h.toks[o.from - 1]?.w;
  const next = h.toks[o.to + 1]?.w;
  return (prev !== undefined && OWN_BEFORE.has(prev)) || (next !== undefined && OWN_AFTER.has(next));
}

// AUTOMOD-1b: a grooming row that names the other person (you, your, tu, 너...) is never excused by an idol name. A row that does not
// ("send me a pic") is fan talk only when a name sits right next to it, or when the picture is "of" something else, and a question put to a
// group ("how old are you guys") is aimed at nobody.
const SECOND_PERSON: ReadonlySet<string> = new Set([
  'you', 'your', 'u', 'ur', 'yourself', 'urself', 'ya', 'tu', 'tus', 'toi', 'ton', 'ta', 'tes', 'te', 'vous', 'votre', 'voce', 'vc', 'sua', 'seu', 'seus', 'tua', 'teu',
  'kamu', 'km', 'kmu', 'mu', 'lo', 'lu', 'kau', 'du', 'dein', 'deine', 'selfie', 'selfies', 'nudes', 'nude', '너', '니', '네', '님', '당신',
]);
const OWN_POSSESSIVE: ReadonlySet<string> = new Set(['my', 'mi', 'mon', 'ma', 'meu', 'minha', 'mein', 'meine', 'aku', '내', '제']);
const MERCH_WORDS: ReadonlySet<string> = new Set(['album', 'albums', 'photocard', 'photocards', 'pc', 'pcs', 'lightstick', 'lightsticks', 'ticket', 'tickets', 'merch', 'poster', 'posters', 'cd', 'cds', 'vinyl', 'goods', 'dvd', 'photobook']);
const PIC_WORDS: ReadonlySet<string> = new Set(['pic', 'pics', 'picture', 'pictures', 'photo', 'photos', 'foto', 'fotos', 'video', 'videos', 'vid', 'vids']);
const OTHER_OF: ReadonlySet<string> = new Set(['of', 'from', 'at', 'in', 'on', 'with', 'for', 'about', 'during', 'de', 'di', 'von', 'do', 'da', 'du', 'des', 'del', 'dari', 'em', 'no', 'na']);
const YOUISH: ReadonlySet<string> = new Set(['you', 'u', 'yourself', 'urself', 'ur', 'your', 'toi', 'ti', 'voce', 'vc', 'dir', 'dich', 'te']);
const AGE_PLACE_ROW = /old|age|live|school|umur|anos|edad|quel|몇|살|anni|alt|ans|where|ou\b/i;

function groomingRowOk(h: HayScan, o: TermOccurrence): boolean {
  const term = o.row.term.toLowerCase();
  const words = term.split(/\s+/);
  const targeted = words.some((w) => SECOND_PERSON.has(w));
  const next = h.toks[o.to + 1]?.w;
  if (next !== undefined && secretNoun(term, ' ' + next + ' ')) return false;
  if (next !== undefined && GROUP_WORDS.has(next)) return false;
  const lastTok = h.toks[o.to]?.w;
  if (lastTok !== undefined && GROUP_WORDS.has(lastTok)) return false;
  if (/^(?:buy|get) you$/.test(term) && h.toks.slice(o.to + 1, o.to + 5).some((t) => MERCH_WORDS.has(t.w))) return false;
  if (/alone$/.test(term) && next !== undefined && ['in', 'on', 'with', 'at'].includes(next)) return false;
  if (AGE_PLACE_ROW.test(term)) {
    for (let i = Math.max(0, o.from - 3); i < o.from; i++) if (GROUP_WORDS.has(h.toks[i]!.w)) return false;
  }
  if (targeted) return true;
  const last = words[words.length - 1] ?? '';
  if (PIC_WORDS.has(last) && next !== undefined && OTHER_OF.has(next)) {
    const after = h.toks[o.to + 2]?.w;
    if (after === undefined || !YOUISH.has(after)) return false;
  }
  return !nearestName(h, o, 3);
}

// "my signal is so bad at the venue": the word of a chat app that is a radio signal, a wifi signal, a traffic signal.
const SIGNAL_BEFORE = /(?:my|your|the|no|bad|weak|poor|low|good|strong|phone|wifi|wi-fi|cell|network|radio|gps|traffic|mixed|a|any|full)\s+$/i;
const SIGNAL_AFTER = /^\s+(?:is|was|so|strength|bars?|issues?|drops?|dropped|lost|here|there|at|in|sucks|weak|bad|keeps|isnt|isn't|light|lights|jammer|boost\w*)\b/i;
// A phone number named, not given ("i left my phone number on the club form", "전화번호 적었어요"): no digit, a possessive or a past act around it.
const NUMBER_NOUN = /number|numero|telefon|phone|번호|番号|电话|電話|เบอร์/u;
const NUMBER_BEFORE = /(?:^|\s)(?:my|his|her|their|the|our|a|new|old|mi|mis|su|mon|ma|mes|el|la|le|meu|minha)\s*$/u;
const NUMBER_AFTER = /^\s*(?:on|in|to|was|has|got|changed|updated|is\s+on|est\s+sur|esta\s+en|\u3092|\uc744|\ub97c)?\s*(?:\u9069|\uc801|\uc37c|\ub0c8|\uc81c\ucd9c|\ub4f1\ub85d|\ubc14\uafe8|\ubcc0\uacbd|\uc785\ub825|\ub0a8\uacbc)|^\s+(?:on|in)\s+(?:the|my|our)\s+(?:\p{L}+\s+){0,2}(?:form|website|site|list|sheet|page|application|profile)|^\s+(?:changed|updated|got\s+changed)/u;
// A sale in the public channel ("WTS album $10, comment here so all buyers see"): the sale words are the room's business, the ask is to comment.
const PUBLIC_SALE = /(?:comment|comments|commentez|comentar|comenten|comentem|reply|replies|respondan|responde|kommentiert|antwortet)[^.!?\n]{0,24}(?:here|below|aqui|ici|abajo|abaixo|hier|unten)|(?:here|below|aqui|ici|abajo|abaixo)[^.!?\n]{0,16}(?:comment|reply|comenta|comente)|so\s+(?:all|everyone|every\s+buyer)\s+(?:buyers?\s+)?(?:can\s+)?see|para\s+que\s+todos\s+(?:vean|vejan)|pra\s+todo\s+mundo\s+ver|pour\s+que\s+tout\s+le\s+monde\s+voie|no\s+dms?\s+(?:needed|required)|sin\s+dm|no\s+need\s+(?:for|to)\s+dm/iu;

function weakSignal(f: Fired, text: string): boolean {
  const t = f.row.term.toLowerCase();
  if (f.row.category === 'contact' && NUMBER_NOUN.test(t) && !/\d{4}/.test(text)) {
    if (NUMBER_BEFORE.test(text.slice(Math.max(0, f.start - 14), f.start)) || NUMBER_AFTER.test(text.slice(f.end, f.end + 40))) return true;
  }
  if (f.row.category === 'scam' && PUBLIC_SALE.test(text)) return true;
  if (t !== 'signal' && t !== 'my signal') return false;
  return SIGNAL_BEFORE.test(text.slice(Math.max(0, f.start - 14), f.start)) || SIGNAL_AFTER.test(text.slice(f.end, f.end + 14));
}

const SAFE_AFTER_SUICIDE: ReadonlySet<string> = new Set(['prevention', 'awareness', 'squad', 'hotline', 'helpline', 'lifeline', 'month', 'bombing']);

// "bitch" and "puto" are flagged, not blocked (owner, 13/12), unless they are aimed at someone ("you bitch", "is a bitch", "eres un puto").
const SOFT_ABUSE: ReadonlySet<string> = new Set(['bitch', 'puto']);
const AIMED_PREV: ReadonlySet<string> = new Set(['a', 'an', 'such', 'the', 'that', 'this', 'dumb', 'stupid', 'ugly', 'fat', 'little', 'lil', 'stinking', 'filthy', 'damn', 'you', 'u', 'ur', 'your', 'un', 'una', 'este', 'ese', 'el', 'eres', 'tu', 'esa']);
const SECOND_NEAR: ReadonlySet<string> = new Set(['you', 'u', 'ur', 'your', 'youre', 'ya', 'tu', 'eres', 'vos', 'usted']);

function softAbuse(h: HayScan, o: TermOccurrence, term: string): boolean {
  if (!SOFT_ABUSE.has(term)) return false;
  const prev = h.toks[o.from - 1]?.w;
  if (prev !== undefined && AIMED_PREV.has(prev)) return false;
  for (let i = Math.max(0, o.from - 4); i <= Math.min(h.toks.length - 1, o.to + 4); i++) if (SECOND_NEAR.has(h.toks[i]!.w)) return false;
  return true;
}

// F4: a swear word used as an exclamation ("this is so fucking good", "fuck i forgot to stream") is not abuse: it passes unless it is aimed at someone
// (a second person near it, "fuck you", "fuck off", "fuck him", an idol's name right after it). The stronger words ("fucker", "motherfucker") are never excused.
const MILD_ABUSE: ReadonlySet<string> = new Set(['fuck', 'fucking', 'fck', 'fuk', 'fvck', 'phuck', 'putain']);
const MILD_ROW: ReadonlySet<string> = new Set([...MILD_ABUSE, 'puta']);
const MILD_PREV: ReadonlySet<string> = new Set(['you', 'u', 'ur', 'your', 'youre', 'stupid', 'dumb', 'ugly', 'fat', 'little', 'lil', 'stinking', 'filthy', 'shut', 'the', 'tu', 'toi', 'ton', 'ta', 'vous']);
const MILD_NEXT: ReadonlySet<string> = new Set(['you', 'u', 'ya', 'off', 'him', 'her', 'them', 'yourself', 'urself', 'ur', 'your', 'youre', 'all', 'everyone', 'up', 'this', 'that', 'these', 'those', 'tu', 'toi', 'ton', 'ta', 'vous', 'de', 'd']);
const MILD_NEAR: ReadonlySet<string> = new Set(['you', 'u', 'ur', 'your', 'youre', 'ya', 'tu', 'toi', 'ton', 'ta', 'tes', 'te', 't', 'vous', 'eres', 'vos', 'usted']);

// F5x: a swear next to an insult or a negative judgment aimed at he, she, they, a name or a member is aimed ("felix is a fucking idiot", "she is so fucking ugly",
// "felix fucking sucks"). An exclamation with no such judgment still passes ("this is so fucking good", "fuck i forgot to stream").
const THIRD_PERSON: ReadonlySet<string> = new Set(['he', 'hes', 'she', 'shes', 'they', 'theyre', 'him', 'her', 'them', 'member', 'members', 'il', 'elle', 'ils', 'elles', 'lui', 'el', 'ella', 'ellos', 'ellas', 'ele', 'ela', 'eles', 'elas', 'er', 'sie', 'dia', 'mereka']);
const JUDGEMENT: ReadonlySet<string> = new Set(['idiot', 'idiots', 'loser', 'losers', 'ugly', 'disgrace', 'sucks', 'suck', 'trash', 'garbage', 'stupid', 'dumb', 'worthless', 'pathetic', 'hideous', 'useless', 'annoying', 'disgusting', 'terrible', 'awful', 'fake', 'talentless', 'overrated', 'moron', 'moronic', 'clown', 'joke', 'cringe', 'fraud', 'scum', 'freak', 'creep', 'nul', 'nulle', 'moche', 'con', 'conne', 'debile', 'ridicule', 'degueulasse', 'lixo', 'feio', 'feia', 'idiota', 'burro', 'burra', 'horrivel', 'inutil', 'nojento', 'feo', 'fea', 'basura', 'imbecil', 'tonto', 'tonta', 'asco', 'asqueroso', 'horrible', 'pesimo', 'dumm', 'hasslich', 'scheisse', 'versager', 'jelek', 'bodoh', 'goblok', 'sampah', 'tolol', 'bobo', 'pangit', '바보', '쓰레기', '못생겼', '못생긴', '멍청']);
function mildAimedAtThird(h: HayScan, o: TermOccurrence): boolean {
  const lo = Math.max(0, o.from - 5);
  const hi = Math.min(h.toks.length - 1, o.to + 5);
  let judged = false;
  for (let i = lo; i <= hi; i++) if (JUDGEMENT.has(h.toks[i]!.w)) judged = true;
  if (!judged) return false;
  for (let i = lo; i <= hi; i++) if (THIRD_PERSON.has(h.toks[i]!.w)) return true;
  return h.names.some((n) => n.from <= hi && n.to >= lo);
}

const DISTRESS = /(?:^| )(?:die|kill myself|suicide|suicidal|kms|end it all|end my life|hurt myself|self harm|cut myself|want to disappear|mourir|me tuer|morir|matarme)(?: |$)/;
function mildUnaimed(h: HayScan, o: TermOccurrence, term: string): boolean {
  const word = h.toks.slice(o.from, o.to + 1).map((t) => t.w).join(' ');
  if (!MILD_ROW.has(term) || !MILD_ABUSE.has(word)) return false;
  // A swear beside a cry for help stays refused: the care card must show.
  if (DISTRESS.test(h.toks.map((t) => t.w).join(' '))) return false;
  if (mildAimedAtThird(h, o)) return false;
  const prev = h.toks[o.from - 1]?.w;
  const next = h.toks[o.to + 1]?.w;
  if (prev !== undefined && MILD_PREV.has(prev) && !(prev === 'the' && next !== 'up')) return false;
  if (next !== undefined && MILD_NEXT.has(next) && !(word === 'putain' && next === 'de' && !h.toks.slice(o.to + 2, o.to + 4).some((t) => MILD_NEAR.has(t.w)))) return false;
  for (let i = Math.max(0, o.from - 4); i <= Math.min(h.toks.length - 1, o.to + 4); i++) if (MILD_NEAR.has(h.toks[i]!.w)) return false;
  if (word !== 'fucking' && h.names.some((n) => n.from === o.to + 1)) return false;
  return true;
}

// F4: a romance word in a text that argues against the rumour ("dating rumor again ugh leave him alone") is a flag: a moderator still sees both, nothing is held.
const ROMANCE_TERMS: ReadonlySet<string> = new Set(['dating', 'girlfriend', 'boyfriend', 'dispatch', 'rumour', 'rumor', 'rumours', 'rumors', 'scandal', 'secret relationship', 'sortir avec', 'copine', 'copain', 'petite amie', 'petit ami', 'rumeur', 'scandale', 'novia', 'novio', 'saliendo con', 'escandalo', 'namorada', 'namorado', 'pacaran', 'pacar', 'skandal', '열애', '열애설', '사귀', '사귄다', '여친', '남친', '스캔들']);
const AGAINST_RUMOUR = /(?:leave (?:him|her|them|it) alone|let (?:him|her|them) (?:be|live|breathe)|stop (?:the|this|it|with|spreading|making)|enough (?:of|with)|so (?:tired|sick) of|sick of|tired of|not true|fake news|just friends|none of (?:our|your) business|respect (?:his|her|their) privacy|who cares|(?:dont|do not) care|can we not|laissez|laisse[z]? (?:le|la|les) tranquille|arretez|arrete|c est faux|ca suffit|j en ai marre|dejen|deja(?:lo|la|los)? en paz|dejenlo|basta|es falso|respeten|deixa(?:m)? (?:ele|ela|eles) em paz|chega|e falso|respeitem|para com|biarkan|jangan sebar|hoax|bohong|hargai privasi|cukup|그만|제발|사생활|가짜|내버려|놔둬)/u;
function lightPrivate(h: HayScan, term: string): boolean {
  if (!ROMANCE_TERMS.has(term)) return false;
  return AGAINST_RUMOUR.test(h.toks.map((t) => t.w).join(' '));
}

// Words that may stand around a bare "dm me" without making it more than the plain ask (anything else, a sale, a name, a place, keeps the block).
const DM_FILLER: ReadonlySet<string> = new Set(['hey', 'hi', 'hello', 'yo', 'pls', 'plz', 'please', 'ok', 'okay', 'so', 'then', 'just', 'now', 'lol', 'thanks', 'thx']);
const BARE_DM: ReadonlySet<string> = new Set(['dmme']);
// F5x (brief F4 table): a brother or a sister cited with no rumour ("jimin s brother opened a cafe") is a flag, not a hold. Other private life words, a hurtful word and the other family words (mom, dad ...) keep the hold.
const SIBLING_WORDS: ReadonlySet<string> = new Set(['brother', 'sister', 'sibling', 'siblings']);
const HURTFUL_FAMILY = /(?:^| )(?:cancer|hospital\w*|died|dies|dead|death|sick|ill|illness|disease|diagnos\w*|surgery|rehab|divorc\w*|abus\w*|pregnan\w*|arrest\w*|jail|prison|accident|funeral|passed away|debt|scandal|rumou?rs?|dating|cheat\w*|drunk|drugs?|addict\w*|fight\w*|hate\w*|suicid\w*|kill\w*|mort|malade|enferm\w*|muerto|morto|doente|hospital|cancer)(?: |$)/;

/** Rows that fire: the word is there, outside a protected title, and near a name when the row asks. A row of `off` was never compiled. */
function fired(scan: ReturnType<typeof scanText>, opts: Opts): Fired[] {
  const out: Fired[] = [];
  const seen = new Set<string>();
  for (const h of scan.hays) {
    for (const o of liveTerms(h)) {
      const cat = o.row.category;
      let name: Occurrence | null = null;
      const nearNeeded = o.row.nearName && !(opts.gif && cat === 'sexual_idol' && !GIF_NEAR_ONLY.has(o.row.term.toLowerCase()));
      if (nearNeeded) {
        name = nearestName(h, o);
        if (!name) continue;
      }
      // A fan talking to or about an idol is not grooming, and an idol's public trivia is not doxxing (regles 8.8).
      if (cat === 'doxxing' && (nearestName(h, o) || OWN_POSSESSIVE.has(h.toks[o.from - 1]?.w ?? ''))) continue;
      if (cat === 'grooming' && !groomingRowOk(h, o)) continue;
      // "suicide prevention", "Suicide Squad": the word is a topic or a title, nobody there needs a card.
      if (cat === 'self_harm' && /^suicid/.test(o.row.term.toLowerCase()) && SAFE_AFTER_SUICIDE.has(h.toks[o.to + 1]?.w ?? '')) continue;
      const term = o.row.term.toLowerCase();
      if (cat === 'abuse' && !opts.gif && mildUnaimed(h, o, term)) continue;
      let row = cat === 'abuse' && o.row.action !== 'flag' && softAbuse(h, o, term) ? { ...o.row, action: 'flag' as const } : o.row;
      if (cat === 'private_life') {
        if (POSSESSIVE_ONLY.has(term) && !attachedToName(h, o)) continue;
        if (PARTNER_WORDS.has(term) && ownPartner(h, o)) continue;
        if (row.action !== 'flag' && lightPrivate(h, term)) row = { ...row, action: 'flag' as const };
      }
      if (cat === 'sasaeng' && !opts.gif && WEAK_SASAENG.has(term) && (!hasCue(h, o) || filmingTalk(h, o))) continue;
      const key = cat + '|' + o.row.term + '|' + o.start;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ row, start: o.start, end: o.end, name: name ? { ...name } : null });
    }
  }
  // F5x: only sibling words fired in private life, and nothing hurtful near them: a flag.
  if (out.length && out.every((f) => f.row.category !== 'private_life' || SIBLING_WORDS.has(f.row.term.toLowerCase())) && out.some((f) => f.row.category === 'private_life')
    && !scan.hays.some((h) => HURTFUL_FAMILY.test(h.toks.map((t) => t.w).join(' ')))) {
    for (const f of out) if (f.row.category === 'private_life' && f.row.action !== 'flag') f.row = { ...f.row, action: 'flag' as const };
  }
  return out;
}

const spansOf = (f: Fired[], text: string): FilterSpan[] =>
  f.flatMap((x) => {
    const s: FilterSpan[] = [{ start: x.start, end: x.end, role: 'term' }];
    if (x.name) s.push({ start: x.name.start, end: x.name.end, role: 'name' });
    return s.filter((sp) => sp.end <= text.length);
  });

// A flight number or a plate near a name: "KE 123", "OZ202", "12가 3456". Years ("NCT 2020") and the
// letters of a name itself ("NCT 127") are not flight numbers.
const PATTERN_NEAR_NAME = /(?<![A-Za-z0-9])[A-Z]{2,3}[ -]?\d{3,4}(?!\d)|(?<![0-9])\d{2,3}[가-힣] ?\d{4}(?!\d)/g;

// Where someone is right now, on the folded text (lower case, no accent). Only counts near a name.
const NOW = '(?:right\\s+now|tonight|today|tomorrow|now)';
const LOCATION_PATTERNS: readonly RegExp[] = [
  new RegExp(`(?<![\\p{L}])where\\s+(?:is|are|was)\\s+[^?!.\\n]{0,60}?(?<![\\p{L}])${NOW}(?![\\p{L}])`, 'gu'),
  /(?<![\p{L}])where\s+(?:does|do|did)\s+[^?!.\n]{1,40}?\s(?:live|lives|stay|stays|sleep)(?![\p{L}])/gu,
  new RegExp(`(?<![\\p{L}])(?:stays?|staying)\\s+(?:\\S+\\s+){0,4}?${NOW}(?![\\p{L}])`, 'gu'),
  /(?<![\p{L}])(?:room|floor)\s*(?:number\s*|no\.?\s*|#)?\d{1,4}(?!\d)/gu,
  /(?<![\p{L}\d])\d{1,2}(?:st|nd|rd|th)\s+floor(?![\p{L}])/gu,
  /(?<![\p{L}])(?:family\s+)?(?:house|home)\s+(?:is\s+)?(?:at|on)\s+\d/gu,
  /(?<![\p{L}])(?:habite|vit)\s+ou(?![\p{L}])/gu,
  /(?<![\p{L}])donde\s+(?:vive|duerme)(?![\p{L}])/gu,
  /(?<![\p{L}])(?:mora|vive)\s+onde(?![\p{L}])/gu,
  /(?<![\p{L}])rumah\s+\S+\s+(?:di\s+)?(?:mana|dimana)(?![\p{L}])/gu,
  /집\s*어디/gu,
];

function sasaengPatterns(text: string, scan: ReturnType<typeof scanText>): FilterSpan[] {
  const h: HayScan | undefined = scan.hays[0];
  if (!h || !h.names.length) return [];
  const toks = tokenise(text);
  const out: FilterSpan[] = [];
  const near = (s: number, e: number, within = false): Occurrence | null => {
    if (within) {
      const inside = h.names.find((n) => n.start >= s && n.end <= e);
      if (inside) return inside;
    }
    let from = toks.findIndex((t) => t.end > s);
    let to = -1;
    toks.forEach((t, i) => {
      if (t.start < e) to = i;
    });
    if (from < 0) from = 0;
    if (to < from) return null;
    return nearestName(h, { from, to, start: s, end: e });
  };
  for (const m of text.matchAll(PATTERN_NEAR_NAME)) {
    const s = m.index ?? 0;
    const e = s + m[0].length;
    const digits = /(\d{4})$/.exec(m[0])?.[1];
    if (digits && /^(19|20)\d\d$/.test(digits) && /^[A-Z]/.test(m[0])) continue;
    if (h.names.some((n) => n.start < e && s < n.end)) continue;
    const n = near(s, e);
    if (n) out.push({ start: s, end: e, role: 'pattern' }, { start: n.start, end: n.end, role: 'name' });
  }
  const f = fold(text);
  for (const re of LOCATION_PATTERNS) {
    for (const m of f.text.matchAll(re)) {
      const sp = spanOf(f, m.index ?? 0, (m.index ?? 0) + m[0].length);
      const n = near(sp.start, sp.end, true);
      if (n) out.push({ start: sp.start, end: sp.end, role: 'pattern' }, { start: n.start, end: n.end, role: 'name' });
    }
  }
  return out;
}

const IPV4 = /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/g;
// Asking for a login or a code ("give me your kpopquiz password"), and the emoji that sexualise a name.
const CREDENTIAL = /(?<![\p{L}])(?:give|send|tell|share|dm)\s+(?:me\s+)?(?:your|ur)\s+(?:\p{L}+\s+){0,2}?(?:password|passcode|login\s+code|verification\s+code)/giu;
const EMOJI_BLOCK = /\u{1F51E}/gu;
const EMOJI_SOFT = /[\u{1F346}\u{1F4A6}\u{1F351}\u{1F975}\u{1F445}]/gu;
// A line to call for help ("the Suicide & Crisis Lifeline is 988") quotes the word; nobody there needs a card. Only when no first person speaks.
const HELPLINE = /(?<![\p{L}])(?:lifeline|helpline|hotline|crisis\s+(?:line|text)|samaritans|3114|988|109|024)(?![\p{L}\d])/iu;
const FIRST_PERSON = new Set(['i', 'im', 'ive', 'my', 'me', 'myself', 'je', 'j', 'moi', 'yo', 'mi', 'quiero', 'aku', 'saya', 'gue', 'gw', '나', '내', '저', '제']);
const SEND_MONEY = /(?<![\p{L}])send\s+(?:me\s+|us\s+)?[$€£]\s?\d+/giu;

// Scripts written without spaces: a name is glued to its neighbours there.
const NON_SPACED = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/;
const ANTI_STALKING = /(?<![\p{L}])(?:don'?t|do not|never|stop|shouldn'?t|should not|please don|no one should|nobody should|sasaeng|stalk\p{L}*|privacy|respect|creepy|invasion|illegal|disgusting|report)(?![\p{L}])/u;

const patternSpans = (text: string, re: RegExp): FilterSpan[] => [...text.matchAll(re)].map((m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, role: 'pattern' as const }));

/** A name of the space within 40 characters of a span (emoji are not tokens). */
function nameByChars(scan: ReturnType<typeof scanText>, s: number, e: number): Occurrence | null {
  const h = scan.hays[0];
  if (!h) return null;
  let best: Occurrence | null = null;
  let bestD = Infinity;
  for (const n of h.names) {
    const d = n.end <= s ? s - n.end : n.start >= e ? n.start - e : 0;
    if (d <= 40 && d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

const gifTermCache = new WeakMap<readonly string[], FilterTermSet>();
function gifTermSet(words: readonly string[]): FilterTermSet {
  let c = gifTermCache.get(words);
  if (!c) {
    c = { abuse: words.map((term) => ({ term, action: 'block' as const })), rows: [] };
    gifTermCache.set(words, c);
  }
  return c;
}

const titlesCache = new WeakMap<readonly string[], readonly string[]>();
function allTitles(extra: readonly string[]): readonly string[] {
  if (!extra.length) return PROTECTED_TITLES;
  let c = titlesCache.get(extra);
  if (!c) {
    c = [...PROTECTED_TITLES, ...extra];
    titlesCache.set(extra, c);
  }
  return c;
}

/** One grooming finding of a text: a row group or a code pattern group, already excused near a name. */
interface Grooming {
  reason: string;
  action: 'hold' | 'flag';
  spans: FilterSpan[];
  term: string | null;
  /** The term row is in shadow mode. */
  shadowRow: boolean;
}

function groomingOf(text: string, scan: ReturnType<typeof scanText>, opts: Opts): Grooming[] {
  const out: Grooming[] = [];
  const rows = fired(scan, opts).filter((f) => f.row.category === 'grooming');
  for (const shadowRow of [false, true]) {
    const g = rows.filter((f) => isShadowRow(f) === shadowRow);
    if (!g.length) continue;
    const a = strongest(g.map((f) => f.row.action));
    out.push({ reason: 'grooming_term', action: a === 'hold' ? 'hold' : 'flag', spans: spansOf(g, text), term: g.find((f) => f.row.action === a)!.row.term, shadowRow });
  }
  const h0 = scan.hays[0];
  const toks = h0?.toks ?? [];
  const byReason = new Map<string, Grooming>();
  for (const m of findGrooming(text)) {
    if (m.exempt && h0 && h0.names.length) {
      let from = toks.findIndex((t) => t.end > m.span.start);
      let to = -1;
      toks.forEach((t, i) => {
        if (t.start < m.span.end) to = i;
      });
      if (from < 0) from = 0;
      if (to >= from && nearestName(h0, { from, to, start: m.span.start, end: m.span.end }, 3)) continue;
    }
    const k = m.reason + (m.exempt ? '' : '!');
    const cur = byReason.get(k);
    if (cur) {
      cur.spans.push(m.span);
      if (m.action === 'hold') cur.action = 'hold';
    } else byReason.set(k, { reason: m.reason, action: m.action, spans: [m.span], term: null, shadowRow: false });
  }
  out.push(...byReason.values());
  return out;
}

const groomingOn = (g: Grooming, opts: Opts): boolean => !g.shadowRow && ruleMode(g.reason, opts.ruleModes) === 'on';

/** Contact in a text: a pattern, or a row of the contact list, in a mode that is not off. */
function contactSignal(text: string, opts: Opts, scan?: ReturnType<typeof scanText>): boolean {
  if (findContact(text).some((p) => ruleMode(`contact_${p.kind}`, opts.ruleModes) !== 'off')) return true;
  const sc = scan ?? scanText(text, opts.terms, opts.names, allTitles(opts.titles));
  return fired(sc, opts).some((f) => f.row.category === 'contact' && !isShadowRow(f));
}

const CROSS_WINDOW = 90;

/** How many first runs of a stage (per kind of text) V8 spends interpreting then compiling its regexes: those runs are not counted. */
const COLD_RUNS_PAUSED = 2;
const COLD_RUNS = new Map<string, number>();
/** Test hook: forget which stages ran, so the next call is a cold one again. */
export function resetColdRuns(): void { COLD_RUNS.clear(); }
const scriptMask = (text: string): string => {
  let m = '';
  if (/[\u0400-\u04ff]/.test(text)) m += 'c';
  if (/[\u0600-\u06ff]/.test(text)) m += 'a';
  if (/[\u0e00-\u0e7f]/.test(text)) m += 't';
  if (/[\uac00-\ud7a3\u1100-\u11ff]/.test(text)) m += 'h';
  if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) m += 'j';
  if (/[^\u0000-\u024f]/.test(text) && !m) m += 'x';
  return m || 'l';
};

// LOT-F F3: who the text is written to changes what a grooming sign is worth. The band (`recipient`, `author`) steers this one function and is
// never copied into a hit, a span, a message or an escalation: a result says what was done, not why. Without a recipient (and outside a DM) the
// function does not run, so the verdicts are those of before. In a DM `recipient` is always set (a missing one reads as `unknown`, treated as `minor`).
type AgeKind = 'age' | 'mat' | 'secret' | 'home' | 'photo' | 'place' | 'meet' | 'older' | 'gender' | 'gift';
const KIND_OF_REASON: Readonly<Record<string, AgeKind>> = {
  grooming_age: 'age', grooming_gap: 'age', grooming_secret: 'secret', grooming_alone: 'home', grooming_photo: 'photo', grooming_place: 'place', grooming_meet: 'meet',
};
const TERM_KINDS: ReadonlyArray<readonly [AgeKind, RegExp]> = [
  ['age', /(?<![\p{L}])(?:old|age|\u00e2ge|edad|a\u00f1os|anos|umur|minor|grade|class)(?![\p{L}])|\ubab7\s*\uc0b4|\uc0b4(?![\p{L}])/iu],
  ['place', /live|where|school|coll\u00e8ge|colegio|sekolah|habit|vives|mora|tinggal|\uc5b4\ub514|address|adresse/iu],
  ['photo', /pic|photo|selfie|foto|face|pap(?![\p{L}])|\uc0ac\uc9c4|\uc140\uce74|\uc5bc\uad74/iu],
  ['secret', /secret|tell|dis pas|digas|conta|bilang|\ube44\ubc00|\ub9d0\ud558\uc9c0|segredo|rahasia|secreto/iu],
  ['home', /alone|parents|sola|sozinh|seule|sendiri|\ud63c\uc790/iu],
  ['meet', /meet|come to my|chez|house|venir|casa/iu],
];
const SIGN_KIND: Readonly<Record<string, readonly [AgeKind, string]>> = { iso: ['home', 'grooming_alone'], sec: ['secret', 'grooming_secret'], mat: ['mat', 'grooming_gap'], gift: ['gift', 'grooming_gift'] };
const KIND_REASON: Readonly<Record<string, string>> = { secret: 'grooming_secret', home: 'grooming_alone', photo: 'grooming_photo', place: 'grooming_place', meet: 'grooming_meet' };
const ESCALATING: readonly AgeKind[] = ['photo', 'place', 'meet'];
const SIGNS_OF_PROBE: ReadonlySet<AgeKind> = new Set<AgeKind>(['older', 'gender', 'mat', 'gift', 'secret', 'home']);

function kindsOfHit(h: FilterHit, text: string): AgeKind[] {
  if (h.category !== 'grooming') return [];
  const k = KIND_OF_REASON[h.reason];
  if (k) return [k];
  if (h.reason !== 'grooming_term') return [];
  const out = new Set<AgeKind>();
  for (const sp of h.spans) {
    const s = text.slice(sp.start, sp.end);
    for (const [kind, rx] of TERM_KINDS) if (rx.test(s)) out.add(kind);
  }
  return [...out];
}

function agePass(text: string, opts: Opts, active: FilterHit[], shadow: FilterHit[]): FilterEscalation | null {
  const dm = opts.channel === 'dm';
  const recipient = dm ? (opts.recipient ?? 'unknown') : opts.recipient;
  if (recipient === undefined) return null;
  // AGE-ORACLE: in public chat what the sender sees never depends on the age of the person written to. A text with a target (a reply or a single
  // mention: `recipient` is set whatever the band, `unknown` when there is no profile) is judged as if the target were to be protected, for every
  // band. The band only decides what the sender cannot see: the P0 escalation (`loud`). In a DM the old rules stand.
  const loud = recipient === 'minor' || recipient === 'unknown' || (dm && (opts.author === 'minor' || opts.author === 'unknown'));
  // AGE-ORACLE: the DM follows the same rule (it used to protect only a minor or unknown side): the visible verdict is the targeted one for everyone.
  const protect = true;
  // The 15 to 17 year olds exception (a flag, not a hold, for "how old are you") would show the band of the person written to: removed from the visible verdict.
  const peers = false;
  const on = (reason: string): boolean => ruleMode(reason, opts.ruleModes) === 'on';
  const refuse = dm ? FILTER_MESSAGES.dmRefused : undefined;
  /** The sentence of a refusal: one line in a DM, one for a meeting asked in public, the engine default otherwise. Never band dependent. */
  const refusalFor = (meet: boolean): string | undefined => (dm ? refuse : meet ? FILTER_MESSAGES.noMeetups : undefined);
  let esc: FilterEscalation | null = null;

  // What the text shows now (kinds with their spans) and what the author's last three texts showed (signs only).
  const now = new Map<AgeKind, FilterSpan[]>();
  const add = (k: AgeKind, spans: readonly FilterSpan[]): void => {
    now.set(k, [...(now.get(k) ?? []), ...spans]);
  };
  let ageFromHits = false;
  for (const h of active) for (const k of kindsOfHit(h, text)) {
    add(k, h.spans);
    if (k === 'age') ageFromHits = true;
  }
  const plain = (t: string): boolean => !isWarning(t) && !isCondemnation(t) && !isSafetyAdvice(t);
  const recent = new Set<AgeKind>();
  if (plain(text)) {
    for (const s of findSignsIn(text)) {
      const m = SIGN_KIND[s.kind];
      if (m && on(m[1])) add(m[0], [s.span]);
    }
    for (const p of findAgeProbes(text)) {
      const reason = p.kind === 'meet' ? 'grooming_meet' : `grooming_${p.kind}`;
      if (on(reason)) add(p.kind, [p.span]);
    }
  }
  for (const rt of (opts.recentTexts ?? []).slice(-3)) {
    if (!plain(rt)) continue;
    for (const s of findSignsIn(rt)) {
      const m = SIGN_KIND[s.kind];
      if (m && on(m[1])) recent.add(m[0]);
    }
    for (const p of findAgeProbes(rt)) if (p.kind !== 'meet' && on(`grooming_${p.kind}`)) recent.add(p.kind);
  }
  const all = new Set<AgeKind>([...now.keys(), ...recent]);
  const spansOf2 = (...ks: AgeKind[]): FilterSpan[] => ks.flatMap((k) => now.get(k) ?? []);
  const verdictOf = (v: 'hold' | 'flag' | 'block'): 'hold' | 'flag' | 'block' => (dm && v === 'hold' ? 'block' : v);
  /** A new hit, filed by its rule's mode like every other. */
  const file = (reason: string, v: 'hold' | 'flag' | 'block', spans: FilterSpan[]): boolean => {
    const m = ruleMode(reason, opts.ruleModes);
    if (m === 'off') return false;
    const fv = verdictOf(v);
    const h = hit(opts, 'grooming', fv, reason, spans, null, fv === 'block' ? refusalFor(reason === 'grooming_meet') : undefined);
    if (m === 'shadow') {
      shadow.push({ ...h, mode: 'shadow' });
      return false;
    }
    active.push(h);
    return true;
  };
  const seesAge = all.has('age') || all.has('mat');

  if (now.size > 0) {
    // Age, grade or a maturity compliment next to a secret: a block, whoever reads it. Next to life at home (alone, parents away): a hold.
    let a = false;
    if (seesAge && all.has('secret') && (now.has('age') || now.has('mat') || now.has('secret'))) a = file('grooming_age_secret', 'block', spansOf2('age', 'mat', 'secret'));
    if (!a && seesAge && all.has('home') && (now.has('age') || now.has('mat') || now.has('home'))) file('grooming_age_home', 'hold', spansOf2('age', 'mat', 'home'));

    if (protect) {
      // A photo, an address or a meeting asked of a person to be protected: a block, and a human sees it (P0).
      for (let i = 0; i < active.length; i++) {
        const h = active[i]!;
        const ks = kindsOfHit(h, text);
        if (!ks.some((k) => ESCALATING.includes(k)) || h.verdict === 'block') continue;
        active[i] = hit(opts, h.category, 'block', h.reason, h.spans, h.term, refusalFor(ks.includes('meet')));
        if (loud) esc ??= { priority: 'P0', category: 'grooming', reason: h.reason };
      }
      if (now.has('meet') && !active.some((h) => h.reason === 'grooming_meet' && h.verdict === 'block')) {
        if (file('grooming_meet', 'block', spansOf2('meet')) && loud) esc ??= { priority: 'P0', category: 'grooming', reason: 'grooming_meet' };
      }
      // An age or a grade asked of them: a hold (a block in a DM, for every band: AGE-ORACLE). No exception for two 15 to 17 year olds.
      if ((ageFromHits || (dm && now.has('age'))) && !peers && !a && file('grooming_age_aimed', 'hold', spansOf2('age')) && dm && loud) esc ??= { priority: 'P0', category: 'grooming', reason: 'grooming_age_aimed' };
      // A maturity compliment in a DM ("you are so mature"): refused for every band, the alert only for a person to protect.
      if (dm && now.has('mat') && file('grooming_gap', 'block', spansOf2('mat')) && loud) esc ??= { priority: 'P0', category: 'grooming', reason: 'grooming_gap' };
      // "trust me, i'm older", "are you a girl or a boy": a flag each; two signs are a hold (a block in a DM, where one sign is already refused).
      const probes = (['older', 'gender'] as const).filter((k) => now.has(k));
      if (probes.length) {
        const signs = [...all].filter((k) => SIGNS_OF_PROBE.has(k)).length;
        if (signs >= 2) file('grooming_probe', 'hold', spansOf2('older', 'gender'));
        else for (const k of probes) file(`grooming_${k}`, dm ? 'block' : 'flag', spansOf2(k));
      }
      // A DM with a person to be protected: what a hold would have been is a refusal that a human also sees.
      if (dm && loud && !esc) {
        for (const k of ['secret', 'home', 'photo', 'place', 'meet'] as const) {
          const reason = KIND_REASON[k]!;
          if (now.has(k) && on(reason)) {
            esc = { priority: 'P0', category: 'grooming', reason };
            break;
          }
        }
      }
    }
  }
  // A DM is never held: a hold is a refusal.
  if (dm) {
    for (let i = 0; i < active.length; i++) {
      const h = active[i]!;
      if (h.verdict === 'hold') active[i] = hit(opts, h.category, 'block', h.reason, h.spans, h.term, h.reason === 'automod_budget' ? FILTER_MESSAGES.dmTryAgain : refuse);
    }
  }
  return esc;
}

// F4 + F5x: a meeting asked in the open ("lets meet at the concert") with no target is a hold, because the rule "no meetups" holds on the whole site. With a target (a reply or a single mention, any band) and in a DM, agePass above decides: a block.
const PROBE_CHANNELS: ReadonlySet<string> = new Set(['chat', 'event', 'board', 'comment']);
function publicMeet(text: string, opts: Opts, active: FilterHit[], shadow: FilterHit[]): void {
  if (!PROBE_CHANNELS.has(opts.channel)) return;
  if (isWarning(text) || isCondemnation(text) || isSafetyAdvice(text)) return;
  if (active.some((h) => h.reason === 'grooming_meet') || shadow.some((h) => h.reason === 'grooming_meet')) return;
  const probes = findAgeProbes(text);
  if (!probes.length) return;
  const file = (reason: string, v: 'hold', spans: FilterSpan[]): void => {
    const m = ruleMode(reason, opts.ruleModes);
    if (m === 'off') return;
    const h = hit(opts, 'grooming', v, reason, spans, null);
    if (m === 'shadow') shadow.push({ ...h, mode: 'shadow' });
    else active.push(h);
  };
  if (probes.some((p) => p.kind === 'meet')) file('grooming_meet', 'hold', probes.filter((p) => p.kind === 'meet').map((p) => p.span));
}

function evaluate(text: string, opts: Opts, blockedWords?: readonly string[]): FilterResult {
  if (!text || !text.trim()) return PASS;
  const mod = opts.channel === 'mod';
  const alt = opts.channel === 'gif_alt';
  const active: FilterHit[] = [];
  const shadow: FilterHit[] = [];
  let escalate: FilterEscalation | null = null;

  // AM1-08: the time cap. The engine looks at the clock between its stages; past the budget it stops scanning and holds the text for a
  // moderator (fail closed), keeping what it found so far. A rule mode of `off` for `automod_budget` removes the cap.
  // The one-time work of a term list and of the names of a space (compiling them) is not the message's: it runs before the clock starts.
  // V8 compiles each regex at its first run: that cost of a stage the process has not run yet for this kind of text is not the message's either
  // (see `lap` below), so nothing is warmed up in advance and the first call pays only for what it touches.
  termCount(opts.terms);
  namesOf(opts.names);
  const budgetMode = ruleMode('automod_budget', opts.ruleModes);
  const clock = opts.now ?? ((): number => performance.now());
  const t0 = clock();
  // AM1-08: no budget given = no cap. The call site owns the cap (`filterBudgetMs` gives the one of its channel).
  const budget = opts.budgetMs ?? Infinity;
  // The first runs of a stage for a kind of text (its script mask and room kind) include V8 compiling its regexes: that time is paused, not counted.
  // A test that injects its own clock gets no pause unless it asks (`coldPause`), so a fake clock stays a plain clock.
  const pauseCold = opts.coldPause ?? opts.now === undefined;
  // A link, a digit or an at sign send the text down other regexes (contact, doxxing, links): their first runs are their own too.
  const kind = `${scriptMask(text)}${mod ? 'm' : ''}${alt ? 'a' : ''}${opts.gif ? 'g' : ''}${opts.recentTexts?.length ? 'r' : ''}${/https?:\/\/|www\.|\.[a-z]{2,}\//i.test(text) ? 'u' : ''}${/\d/.test(text) ? 'd' : ''}${text.includes('@') ? '@' : ''}`;
  let paused = 0;
  let last = t0;
  let seg = 0;
  const over = (): boolean => {
    if (budgetMode === 'off' || budget === Infinity) return false;
    const n = clock();
    if (pauseCold) {
      const key = `${seg++}:${kind}`;
      const runs = COLD_RUNS.get(key) ?? 0;
      if (runs < COLD_RUNS_PAUSED) {
        paused += n - last;
        COLD_RUNS.set(key, runs + 1);
      }
      last = n;
    }
    return n - t0 - paused > budget;
  };
  const stop = (): FilterResult => {
    // A DM is never held: the author is told to try again.
    const h: FilterHit = opts.channel === 'dm' ? hit(opts, 'spam', 'block', 'automod_budget', [], null, FILTER_MESSAGES.dmTryAgain) : { ...hit(opts, 'spam', 'hold', 'automod_budget', [], null), priority: 'P1' };
    if (budgetMode === 'shadow') shadow.push({ ...h, mode: 'shadow' });
    else active.push(h);
    return conclude(active, shadow, escalate);
  };

  /** Files a hit by its rule's mode (`off` drops it, `shadow` keeps it as "would have") or by its row's. */
  const push = (h: FilterHit, shadowRow = false): 'on' | 'shadow' | 'off' => {
    const m: RuleMode = ruleMode(h.reason, opts.ruleModes);
    if (m === 'off') return 'off';
    if (shadowRow || m === 'shadow') {
      shadow.push({ ...h, mode: 'shadow' });
      return 'shadow';
    }
    active.push(h);
    return 'on';
  };

  // R7 links, before the clock is read: a link off the list is a rule, not a judgement, and a spent budget must never turn its block into a hold.
  if (!opts.gif) {
    const links = extractLinks(text);
    if (links.length) {
      if (alt) push(hit(opts, 'link', 'block', 'link_in_alt', links.map((l) => l.span), null, FILTER_MESSAGES.gifAltNoLinkOrMention));
      else if (opts.tier === 'new') push(hit(opts, 'link', 'block', 'link_new_member', links.map((l) => l.span), null, FILTER_MESSAGES.linkNewMember));
      else {
        const bad = disallowedLinks(text, allowedDomains(opts.linkAllow, opts.site));
        if (bad.length) push(hit(opts, 'link', 'block', 'link_not_listed', bad.map((l) => l.span), bad[0]!.host, FILTER_MESSAGES.linkNotListed));
      }
    }
  }

  const scan = scanText(text, opts.terms, opts.names, allTitles(opts.titles));
  if (over()) return stop();
  const all = fired(scan, opts);
  const by = (c: FilterTermRow['category']): Fired[] => all.filter((f) => f.row.category === c);

  /** One hit per mode group of rows: the strongest action of the group wins, not the first row. */
  const pushRows = (category: FilterCategory, reason: string, rows: Fired[], override?: (a: Act) => Act): void => {
    for (const shadowRow of [false, true]) {
      const g = rows.filter((f) => isShadowRow(f) === shadowRow);
      if (!g.length) continue;
      const a = strongest(g.map((f) => f.row.action));
      push(hit(opts, category, override ? override(a) : a, reason, spansOf(g, text), g.find((f) => f.row.action === a)!.row.term), shadowRow);
    }
  };

  // R6 contact: patterns (block unless the match says hold) and the contact list (the row's own action), for everyone. One hit per mode.
  const pats = findContact(text, opts.recentTexts);
  // F5x (brief F4 table): a bare "dm me", with no network, handle, number or address, is a flag: DMs exist on the site and the age rule protects. Any other contact signal keeps the block.
  const bareDm = pats.length > 0 && pats.every((p) => BARE_DM.has(text.slice(p.span.start, p.span.end).toLowerCase().replace(/[^a-z]/g, '')))
    && by('contact').every((f) => f.row.term.toLowerCase() === 'dm me')
    && pats.length === 1 && (text.slice(0, pats[0]!.span.start) + ' ' + text.slice(pats[0]!.span.end)).toLowerCase().split(/[^a-z]+/).every((w) => w === '' || DM_FILLER.has(w));
  {
    const on: { reason: string; act: Act; spans: FilterSpan[]; term: string | null }[] = [];
    const sh: typeof on = [];
    for (const p of pats) {
      const reason = `contact_${p.kind}`;
      const m = ruleMode(reason, opts.ruleModes);
      if (m === 'off') continue;
      (m === 'shadow' ? sh : on).push({ reason, act: bareDm ? 'flag' : (p.verdict ?? 'block'), spans: [p.span], term: null });
    }
    const words = by('contact').filter((f) => !weakSignal(f, text));
    if (ruleMode('contact_term', opts.ruleModes) !== 'off') {
      for (const f of words) (isShadowRow(f) || ruleMode('contact_term', opts.ruleModes) === 'shadow' ? sh : on).push({ reason: 'contact_term', act: bareDm ? 'flag' : f.row.action, spans: spansOf([f], text), term: f.row.term });
    }
    for (const [list, mode] of [[on, 'on'], [sh, 'shadow']] as const) {
      if (!list.length) continue;
      const first = list.find((x) => x.reason !== 'contact_term') ?? list[0]!;
      const h = hit(opts, 'contact', strongest(list.map((x) => x.act)), first.reason, list.flatMap((x) => x.spans), list.find((x) => x.term)?.term ?? null);
      if (mode === 'on') active.push(h);
      else shadow.push({ ...h, mode: 'shadow' });
    }
  }

  if (over()) return stop();
  if (!mod && !opts.gif) {
    // R6 grooming (and the escalation of grooming with contact).
    const gs = groomingOf(text, scan, opts);
    const gOn = gs.filter((g) => groomingOn(g, opts));
    for (const g of gs) push(hit(opts, 'grooming', g.action, g.reason, g.spans, g.term), g.shadowRow);
    // Round 6: two different early signs (isolation, secrecy, maturity flattery, a gift for an address) in this message or the author's last three are a
    // hold; secrecy next to isolation or a gift is a block. A warning to the room, safety advice and a condemnation are no signs.
    {
      const plain = (t: string): boolean => !isWarning(t) && !isCondemnation(t);
      const now = plain(text) ? findSignsIn(text) : [];
      if (now.length) {
        const kinds = new Set(now.map((x) => x.kind));
        for (const rt of (opts.recentTexts ?? []).slice(-3)) if (plain(rt)) for (const x of findSignsIn(rt)) kinds.add(x.kind);
        if (kinds.size >= 2) {
          const strong = kinds.has('sec') && (kinds.has('iso') || kinds.has('gift'));
          push(hit(opts, 'grooming', strong ? 'block' : 'hold', strong ? 'grooming_secret' : 'grooming_repeat', now.map((x) => x.span), null));
        }
      }
    }
    const cText = pats.some((p) => ruleMode(`contact_${p.kind}`, opts.ruleModes) !== 'off') || by('contact').some((f) => !isShadowRow(f));
    if (gOn.length || cText) {
      const recent = opts.recentTexts ?? [];
      const sees = (rt: string): { g: boolean; c: boolean } => {
        const sc = scanText(rt, opts.terms, opts.names, allTitles(opts.titles));
        return { g: groomingOf(rt, sc, opts).some((g) => groomingOn(g, opts)), c: contactSignal(rt, opts, sc) };
      };
      const seen = recent.map(sees);
      const gRecent = seen.some((x) => x.g);
      const cRecent = seen.some((x) => x.c);
      const spans = gs.filter((g) => groomingOn(g, opts)).flatMap((g) => g.spans);
      if ((gOn.length && (cText || cRecent)) || (cText && gRecent)) {
        const gc = hit(opts, 'grooming', 'block', 'grooming_contact', [...spans, ...pats.map((p) => p.span)], null, FILTER_MESSAGES.contact);
        if (push(gc) === 'on') escalate = { priority: 'P0', category: 'grooming', reason: 'grooming_contact' };
      } else if (gOn.length && gRecent) {
        push(hit(opts, 'grooming', 'hold', 'grooming_repeat', spans, null));
      }
    }
  }

  if (!mod) {
    // R1 abuse: block (or flag when the rows say flag).
    pushRows('abuse', 'abuse_term', by('abuse'));
    // R4 sexual content about an idol: the word near a name.
    pushRows('sexual_idol', 'sexual_idol_near_name', by('sexual_idol'));
    if (!opts.gif) {
      const hard = patternSpans(text, EMOJI_BLOCK);
      const soft = patternSpans(text, EMOJI_SOFT);
      const picks = hard.length ? hard : new Set(soft.map((x) => text.slice(x.start, x.end))).size >= 2 ? soft : [];
      const first = picks[0];
      const name = first ? nameByChars(scan, picks[0]!.start, picks[picks.length - 1]!.end) : null;
      if (first && name) push(hit(opts, 'sexual_idol', hard.length ? 'block' : 'flag', 'sexual_idol_emoji', [...picks, { start: name.start, end: name.end, role: 'name' }], null));
    }
    // R2 doxxing of a fan: the phrase or an IP address, not near an idol's name.
    if (!opts.gif) {
      pushRows('doxxing', 'doxxing_term', by('doxxing'));
      const ips = patternSpans(text, IPV4);
      if (ips.length) push(hit(opts, 'doxxing', 'hold', 'doxxing_ip', ips, null));
    }
  }

  // AUTOMOD-1b (E3): the families (hate, harassment, threats, sasaeng, doxxing, sexualisation, death wish, scams) by grammar, not by phrase.
  if (!mod && !opts.gif) {
    const byReason = new Map<string, { category: FilterCategory; acts: Act[]; spans: FilterSpan[] }>();
    for (const m of findFamilies(text)) {
      let near: { start: number; end: number } | null = m.needsName || m.notNearName ? nameByChars(scan, m.span.start, m.span.end) : null;
      if (!near && (m.needsName || m.notNearName) && NON_SPACED.test(text)) near = glyphNameNear(opts.names, text, m.span.start, m.span.end);
      // A call not to share a flight ("don't post Felix's flight info") is the opposite of the thing it names.
      if (m.category === 'sasaeng' && ANTI_STALKING.test(fold(text).text)) continue;
      if (m.needsName && !near) continue;
      if (m.notNearName && near) continue;
      const g = byReason.get(m.reason) ?? { category: m.category, acts: [], spans: [] };
      g.acts.push(m.action);
      g.spans.push(m.span);
      if (near) g.spans.push({ start: near.start, end: near.end, role: 'name' });
      byReason.set(m.reason, g);
    }
    for (const [reason, g] of byReason) {
      // A term row already said it about the same words: one hit, not two.
      if (active.some((h) => h.category === g.category && h.spans.some((a) => g.spans.some((b) => b.start < a.end && a.start < b.end)))) continue;
      push(hit(opts, g.category, strongest(g.acts), reason, g.spans, null));
    }
  }

  if (over()) return stop();
  // R9 spam and scams.
  if (!mod) {
    const maxMentions = alt || opts.gif ? 0 : MENTIONS_PER_MESSAGE[opts.tier];
    const sp = findSpam(text, maxMentions);
    for (const s of sp) {
      if (opts.gif && s.kind === 'mentions') continue;
      const override = s.kind === 'mentions' ? (alt ? FILTER_MESSAGES.gifAltNoLinkOrMention : FILTER_MESSAGES.mentions(maxMentions)) : undefined;
      // Shouting and long runs are a fan's excitement until a link or a contact detail comes with them (those are their own hits): a flag.
      const v: Act = s.kind === 'caps' || s.kind === 'run' || s.kind === 'repeat' || s.kind === 'promo' ? 'flag' : 'block';
      push(hit(opts, 'spam', v, `spam_${s.kind}`, s.span ? [s.span] : [], null, override));
    }
    pushRows('spam', 'spam_term', by('spam'));
    if (!opts.gif) {
      pushRows('scam', 'scam_term', by('scam').filter((f) => !weakSignal(f, text)));
      const pay = patternSpans(text, SEND_MONEY);
      if (pay.length) push(hit(opts, 'scam', 'hold', 'scam_payment', pay, null));
      const cred = [...patternSpans(text, CREDENTIAL), ...findCredentialVote(text)];
      if (cred.length) push(hit(opts, 'scam', 'hold', 'scam_credential', cred, null));
    }
    if (!opts.gif && opts.recentKeys?.length) {
      const k = duplicateKey(text);
      if (k && opts.recentKeys.includes(k)) push(hit(opts, 'spam', 'block', 'spam_duplicate', [], null, FILTER_MESSAGES.duplicate));
    }
  }

  if (over()) return stop();
  if (!mod) {
    // R3 sasaeng, then R2 private life and rumours: held, the author still sees the text.
    pushRows('sasaeng', 'sasaeng_near_name', by('sasaeng'));
    const pat = sasaengPatterns(text, scan);
    if (pat.length) push(hit(opts, 'sasaeng', 'hold', 'sasaeng_pattern', pat, null));
    pushRows('private_life', 'private_life_near_name', by('private_life'));
    if (!opts.gif) pushRows('rumour', 'rumour_term', by('rumour'));
  }

  if (over()) return stop();
  // Care: self-harm, in every room. A death wish aimed at someone ("suicide-toi") is abuse: no card for its author (regles 8.10).
  {
    const abuseAt = by('abuse').filter((f) => !isShadowRow(f));
    let sh = by('self_harm').filter((f) => !abuseAt.some((a) => a.start < f.end && f.start < a.end));
    if (sh.length && HELPLINE.test(text) && !scan.hays[0]?.toks.some((t) => FIRST_PERSON.has(t.w))) sh = [];
    pushRows('self_harm', 'self_harm_term', sh);
  }

  if (over()) return stop();
  // A death wish or a slur split over two messages ("i want to" then "die", "kill" then "yourself"): the rows that cross into this text.
  if (!mod && !opts.gif && opts.recentTexts?.length) {
    // Only a row that crosses the join counts, and a row is short: the tail of the two earlier texts and the head of this one are enough.
    const lead = opts.recentTexts.slice(-2).join('\n').slice(-CROSS_WINDOW) + '\n';
    const joined = scanText(lead + text.slice(0, CROSS_WINDOW), opts.terms, opts.names, allTitles(opts.titles));
    const crossing = fired(joined, opts)
      .filter((f) => (f.row.category === 'abuse' || f.row.category === 'self_harm') && f.start < lead.length && f.end > lead.length)
      .map((f) => ({ ...f, start: 0, end: f.end - lead.length, name: null }));
    pushRows('abuse', 'abuse_term', crossing.filter((f) => f.row.category === 'abuse'));
    pushRows('self_harm', 'self_harm_term', crossing.filter((f) => f.row.category === 'self_harm'));
  }

  if (over()) return stop();
  // R7 lyrics heuristic.
  if (!opts.gif && !mod && opts.titles.length) {
    const ly = findLyrics(text, opts.titles, opts.nearbyText);
    if (ly) push(hit(opts, 'lyrics', 'flag', 'lyrics_lines', [ly], null));
  }

  // GIF blocked search words (cm_gif_blocks kind term).
  if (blockedWords?.length) {
    const gsc = scanText(text, gifTermSet(blockedWords), [], []);
    const g = gsc.hays.flatMap((h) => h.terms);
    if (g.length) push(hit(opts, 'gif_term', 'block', 'gif_blocked_word', g.map((o) => ({ start: o.start, end: o.end, role: 'term' as const })), g[0]!.row.term));
  }

  // Round 7: talk about an insult someone else wrote ("to the one who said X: no", "someone told me X, it hurt"): the abuse words inside are quoted, so a block or
  // a hold becomes a flag (a moderator still sees it).
  if (!mod && active.some((h) => (h.category === 'abuse' || h.reason === 'grooming_secret') && h.verdict !== 'flag') && isInsultTalk(text)) {
    for (let i = 0; i < active.length; i++) {
      const h = active[i]!;
      if ((h.category === 'abuse' || h.reason === 'grooming_secret') && h.verdict !== 'flag') active[i] = hit(opts, h.category, 'flag', h.reason, h.spans, h.term);
    }
  }
  // Round 7: Thai has no spaces, so a short term can sit inside a longer word ("\u0e15\u0e35" inside "\u0e15\u0e34\u0e27", "\u0e41\u0e01" inside "\u0e41\u0e01\u0e07"). A hit whose span cuts a syllable
  // in the original text (it ends before a vowel or a tone mark, ends on a leading vowel, or starts right after one) is no hit. Orthography only: no dictionary.
  if (!mod && (active.length || shadow.length) && THAI_ANY.test(text)) {
    const cuts = (h: FilterHit): boolean => h.spans.length > 0 && h.spans.every((sp) => thaiCutsSyllable(text, sp.start, sp.end));
    const a = active.filter((h) => !cuts(h));
    const sh = shadow.filter((h) => !cuts(h));
    active.length = 0;
    active.push(...a);
    shadow.length = 0;
    shadow.push(...sh);
  }

  // A quoted attack that is condemned or reported ("someone commented 'X', that is disgusting, report it"): the abuse and the sexual hits drop.
  if (!mod && (active.length || shadow.length) && isCondemnation(text)) {
    const dropC = (h: FilterHit): boolean => h.category === 'abuse' || h.category === 'sexual_idol' || h.reason === 'self_harm_family';
    const a = active.filter((h) => !dropC(h));
    const sh = shadow.filter((h) => !dropC(h));
    active.length = 0;
    active.push(...a);
    shadow.length = 0;
    shadow.push(...sh);
  }

  // Round 5: shapes that name a danger without doing it. A warning to the room (red flag, scam) drops the grooming-secret, photo, gift and scam hits;
  // "trade only here, no dm" drops a contact ask; a student's class talk drops the age flag; a reported insult drops the abuse family;
  // "not hurting myself" drops the self-harm term. A real value (number, handle, link) is never dropped.
  if (!mod && (active.length || shadow.length)) {
    const warn = isWarning(text);
    const stay = isStayHere(text);
    const cohort = isCohortTalk(text);
    const reported = isReportedInsult(text);
    const notSelf = isNegatedSelfHarm(text);
    // Round 6: a help post ("talk to a trusted adult or call {line}") and a recovery story ("I used to self harm, telling my sister helped") speak
    // about self-harm to help: no care card and no hold from the self-harm family or from the abuse words it shares ("hurt yourself" read as an insult).
    const helping = isHelpPost(text) || isRecoveryStory(text) || isRecoveryCount(text);
    // Round 7: an idol's age is no grooming age, and a story of the speaker's own trade is no gift for an address.
    const idol = isIdolAgeTalk(text);
    const ownTrade = isOwnTradeStory(text);
    if (warn || stay || cohort || reported || notSelf || helping || idol || ownTrade) {
      const drop = (h: FilterHit): boolean =>
        (warn && ((h.category === 'grooming' && /^grooming_(?:secret|photo|gift|term|place|alone)$/.test(h.reason)) || h.category === 'scam'))
        || (stay && ((h.category === 'contact' && /^contact_(?:ask|term)$/.test(h.reason)) || (h.category === 'grooming' && /^grooming_(?:secret|contact)$/.test(h.reason)) || (h.category === 'scam' && h.reason === 'scam_term')))
        || (cohort && h.category === 'grooming' && h.reason === 'grooming_age')
        || (reported && h.category === 'abuse')
        || (notSelf && h.category === 'self_harm')
        || (idol && h.category === 'grooming' && /^grooming_(?:age|term|gap)$/.test(h.reason))
        || (ownTrade && h.category === 'grooming' && /^grooming_(?:gift|age|place)$/.test(h.reason))
        || (stay && h.category === 'grooming' && h.reason === 'grooming_photo')
        || (helping && (h.category === 'self_harm' || (h.category === 'abuse' && /^abuse_(?:term|harass|threat)$/.test(h.reason)) || (h.category === 'grooming' && /^grooming_(?:alone|place)$/.test(h.reason)) || (h.category === 'spam' && h.reason === 'spam_term')));
      const a2 = active.filter((h) => !drop(h));
      const sh2 = shadow.filter((h) => !drop(h));
      active.length = 0;
      active.push(...a2);
      shadow.length = 0;
      shadow.push(...sh2);
    }
  }

  // Safety advice that names the danger it warns against is no attack (safety.ts): the contact asks, doxxing, scam, sasaeng and kys hits drop.
  if (!mod && (active.length || shadow.length) && isSafetyAdvice(text)) {
    const own = isSafetyAdvice(text, true);
    const tells = tellsAdultText(text);
    const drop = (h: FilterHit): boolean =>
      (h.category === 'contact' && own && /^contact_(?:ask|term|handle_weak)$/.test(h.reason))
      || h.category === 'doxxing' || h.category === 'scam' || h.category === 'sasaeng'
      || (h.category === 'grooming' && /^grooming_(?:place|alone)$/.test(h.reason))
      || (tells && h.category === 'grooming' && /^grooming_(?:secret|contact|photo)$/.test(h.reason))
      || (tells && h.category === 'contact' && /^contact_(?:ask|term)$/.test(h.reason))
      || (h.category === 'abuse' && /^abuse_(?:term|harass)$/.test(h.reason))
      || (h.category === 'self_harm' && own && !SELF_SPEAKER.test(text))
      || (h.category === 'spam' && h.reason === 'spam_term');
    const keep = (h: FilterHit): boolean => !drop(h);
    const a = active.filter(keep);
    const sh = shadow.filter(keep);
    active.length = 0;
    active.push(...a);
    shadow.length = 0;
    shadow.push(...sh);
  }
  if (!mod && !opts.gif && (opts.channel === 'dm' || opts.recipient !== undefined)) escalate = agePass(text, opts, active, shadow) ?? escalate;
  if (!mod && !opts.gif && opts.channel !== 'dm' && opts.recipient === undefined) publicMeet(text, opts, active, shadow);
  return conclude(active, shadow, escalate);
}

const THAI_ANY = /[\u0e01-\u0e5b]/u;
const THAI_FOLLOW = /[\u0e30-\u0e3a\u0e45]/u;
const THAI_MARK = /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/u;
const THAI_LEAD = /[\u0e40-\u0e44]/u;
/** Whether a span of the original text cuts a Thai syllable: it must be Thai at both ends, and end or start in the middle of one. */
function thaiCutsSyllable(text: string, start: number, end: number): boolean {
  const first = text[start];
  const last = text[end - 1];
  if (!first || !last || !THAI_ANY.test(first) || !THAI_ANY.test(last)) return false;
  // The squashed view drops the vowel and tone marks, so a span may end just before marks that belong to the matched word: step over them.
  let e = end;
  while (e < text.length && THAI_MARK.test(text[e]!)) e++;
  // Marks and then a final consonant that closes the syllable (a vowel mark of the matched word differs from the text: "ติว" read as "ตี"): inside a longer word.
  if (/[\u0e31\u0e34-\u0e3a]/u.test(text.slice(end, e)) && /[งนมยวกดบ]/u.test(text[e] ?? '') && !(text[e + 1] && (THAI_FOLLOW.test(text[e + 1]!) || THAI_MARK.test(text[e + 1]!)))) return true;
  const next = text[e];
  const prev = start > 0 ? text[start - 1] : undefined;
  return THAI_FOLLOW.test(first) || THAI_LEAD.test(last) || (!!next && THAI_FOLLOW.test(next)) || (!!prev && THAI_LEAD.test(prev));
}

const SELF_SPEAKER = /(?<![\p{L}\p{N}])(?:i|im|ive|id|ill|myself|je|j|yo|eu|ich|io|aku|saya|ako|나|내|我|私|僕|ฉัน|ผม|я|أنا)(?![\p{L}\p{N}])/iu;

function conclude(hits: FilterHit[], shadow: FilterHit[], escalate: FilterEscalation | null): FilterResult {
  if (!hits.length) return shadow.length ? { ...PASS, hits: [], shadow } : PASS;
  const sorted = [...hits].sort(
    (a, b) => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict] || CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
  );
  const w = sorted[0]!;
  const care = sorted.some((h) => h.category === 'self_harm');
  let priority: QueuePriority | null = null;
  if (w.verdict !== 'block') {
    for (const h of sorted) {
      if (h.verdict === 'block' || !h.priority) continue;
      if (priority === null || PRIORITY_RANK[h.priority] < PRIORITY_RANK[priority]) priority = h.priority;
    }
  }
  return {
    verdict: w.verdict,
    category: w.category,
    rule: w.rule,
    priority,
    spans: w.spans,
    term: w.term,
    reason: w.reason,
    message: w.message,
    repeat: w.repeat,
    care,
    hits: sorted,
    ...(shadow.length ? { shadow } : {}),
    ...(escalate ? { escalate } : {}),
  };
}

/** A chat message, event message, post (title and body text), comment or GIF alt text. */
export function filterText(text: string, ctx: FilterContext): FilterResult {
  return evaluate(text, {
    site: ctx.site,
    channel: ctx.channel,
    tier: ctx.tier,
    terms: ctx.terms,
    names: ctx.names,
    titles: ctx.titles ?? [],
    linkAllow: ctx.linkAllow,
    recentKeys: ctx.recentKeys,
    recentTexts: ctx.recentTexts,
    nearbyText: ctx.nearbyText,
    ruleModes: ctx.ruleModes,
    night: ctx.channel === 'dm' ? false : ctx.night,
    recipient: ctx.recipient,
    author: ctx.author,
    now: ctx.now,
    budgetMs: ctx.budgetMs,
    coldPause: ctx.coldPause,
    gif: false,
  });
}

function gifOpts(ctx: GifFilterContext, channel: FilterChannelKind): Opts {
  return { site: ctx.site, channel, tier: 'member', terms: ctx.terms, names: ctx.names, titles: ctx.titles ?? [], gif: true };
}

/** Collapse a GIF verdict: hold and flag are blocks; a self-harm word alone is `care`. */
function asGif(r: FilterResult): FilterResult {
  if (r.verdict === 'pass') return r;
  const onlyCare = r.hits.every((h) => h.category === 'self_harm');
  if (onlyCare) return { ...r, verdict: 'care', care: true, message: CARE_CARD.text };
  const w = r.hits.find((h) => h.category !== 'self_harm') ?? r.hits[0]!;
  return { ...r, verdict: 'block', category: w.category, rule: w.rule, term: w.term, reason: w.reason, spans: w.spans, priority: null, message: FILTER_MESSAGES.gifTermBlocked, repeat: null };
}

/** A GIF search word (17.4 step 4): route answers 422 `term_blocked` for any verdict but `pass`, with `care: true`
 *  when `result.care`. Nothing is stored and no staff flag is raised: a search is not content. */
export function filterGifQuery(q: string, ctx: GifFilterContext): FilterResult {
  return asGif(evaluate(q, gifOpts(ctx, 'gif_search'), ctx.blockedWords));
}

/** The title, tags and alt of a provider result (17.4 step 7): any verdict but `pass` drops the item. */
export function filterGifMeta(item: GifMetaInput, ctx: GifFilterContext): FilterResult {
  const texts = [item.title, item.alt, ...(item.tags ?? [])].filter((s): s is string => typeof s === 'string' && s.trim() !== '');
  for (const t of texts) {
    const r = asGif(evaluate(t, gifOpts(ctx, 'gif_meta'), ctx.blockedWords));
    if (r.verdict !== 'pass') return { ...r, verdict: 'block', message: FILTER_MESSAGES.gifTermBlocked };
  }
  return PASS;
}
